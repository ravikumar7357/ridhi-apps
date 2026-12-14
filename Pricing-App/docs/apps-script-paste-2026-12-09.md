# Apps Script paste — 9 Dec 2026 · Create Listing: competitor mix

Two files change: **ListingCreate.gs** and **ListingAI.gs**. **Part 2** (later the same day, at the end of this file) changes ListingAI.gs again — What's true for OUR product. Code.gs does not change. Paste them yourself in the Apps Script editor — never `clasp push`.

The repo already has these changes (Pricing-API/ListingCreate.gs and Pricing-API/ListingAI.gs), so this file and the repo always match.

**Until this is pasted the page still works:**
- Fetch falls back to `?lfix=cat`, so there is no picture count or sales rank.
- The ✨ Mix button says "AI mix needs the backend update" and is greyed out.
- "Prepare from our rules" writes the text, with every check (brand names out, no sentence close to a competitor's, the attribute votes, the keywords).

## Before you start — check what the editor has

1. **ListingCreate.gs:** search for `function lcreateComp_`.
   - **Found** → do edits 1–3 below.
   - **Not found** → the 30 Nov update was never pasted. Paste the whole block from section A at the end of ListingCreate.gs instead of edits 1–3. Then open **Code.gs**, search for `if (p.lfix === 'cat')`, and if the next line is not `if (p.lfix === 'comp') …`, add this line right after it:
     ```js
         if (p.lfix === 'comp') return json_(lcreateComp_(p));   // Create Listing B (ListingCreate.gs): competitor ASINs, READ-ONLY, nothing sent
     ```
2. **ListingAI.gs:** search for `WORDS OF THE TYPE (FACTS.vocab, 4 Dec 2026)`.
   - **Found** → do edits 4–10 below.
   - **Not found** → the editor's ListingAI.gs is older than the repo (earlier updates not pasted). Do not do the edits. Instead select all of ListingAI.gs in the editor and replace it with the whole of the repo's **Pricing-API/ListingAI.gs**.

Each "Find" block must appear exactly once. Do the edits in this order, then **Save** (Ctrl+S) and **Deploy → Manage deployments → Edit → New version → Deploy**, so the web app uses the new code.

## ListingCreate.gs

### 1 · ListingCreate.gs — lcreateComp_ — also read the pictures and the measured dimensions

Find (Ctrl+F the first line, then select exactly these lines):

```js
    + '&identifiersType=ASIN&pageSize=20&includedData=attributes,summaries,salesRanks,productTypes,classifications', 'get');
```

Replace them with:

```js
    + '&identifiersType=ASIN&pageSize=20&includedData=attributes,summaries,salesRanks,productTypes,classifications,images,dimensions', 'get');
```

### 2 · ListingCreate.gs — lcreateComp_ — return the picture count and the dimensions

Find (Ctrl+F the first line, then select exactly these lines):

```js
    var attrs = {};
    Object.keys(it.attributes || {}).forEach(function (k) { if (!/image|locator/.test(k)) attrs[k] = (it.attributes[k] || []).slice(0, 10); });
    return { asin: it.asin, title: s.itemName || '', brand: s.brand || s.brandName || '', pt: pt,
      browse: (s.browseClassification && s.browseClassification.displayName) || (cl && cl.displayName) || '', path: path.filter(Boolean).join(' › '),
      rank: rk ? { r: Number(rk.rank) || 0, c: rk.title || '' } : null, price: Number(prices[it.asin]) || 0, attributes: attrs };
```

Replace them with:

```js
    var attrs = {};
    Object.keys(it.attributes || {}).forEach(function (k) { if (!/image|locator/.test(k)) attrs[k] = (it.attributes[k] || []).slice(0, 10); });
    // (9 Dec 2026) the number of pictures (each variant once: MAIN, PT01 …) and the catalogue's measured weight / dimensions
    var vs = {};
    (((it.images || [])[0] || {}).images || []).forEach(function (im) { if (im && im.variant) vs[im.variant] = 1; });
    var dm = ((it.dimensions || [])[0] || {}).item || {};
    return { asin: it.asin, title: s.itemName || '', brand: s.brand || s.brandName || '', pt: pt,
      browse: (s.browseClassification && s.browseClassification.displayName) || (cl && cl.displayName) || '', path: path.filter(Boolean).join(' › '),
      rank: rk ? { r: Number(rk.rank) || 0, c: rk.title || '' } : null, price: Number(prices[it.asin]) || 0, attributes: attrs,
      imgN: (it.images || []).length ? Object.keys(vs).length : null,
      dims: { weight: dm.weight || null, length: dm.length || null, width: dm.width || null, height: dm.height || null } };
```

### 3 · ListingCreate.gs — New test function lcreateCompTest (after lcreateComp_, at the end of the file)

Find (Ctrl+F the first line, then select exactly these lines):

```js
  return { ok: true, items: items, notFound: asins.filter(function (a) { return !seen[a]; }) };
}
```

Replace them with:

```js
  return { ok: true, items: items, notFound: asins.filter(function (a) { return !seen[a]; }) };
}
/** (9 Dec 2026) After pasting: one competitor read (READ-ONLY) — its number of pictures and measured weight / dimensions. Any competitor
 *  ASIN: Script Property COMP_TEST_ASIN, else the example below. */
function lcreateCompTest() {
  var asin = prop_('COMP_TEST_ASIN') || 'B07YD4XCT3';
  var r = lcreateComp_({ brand: 'SP', asins: asin });
  if (!r.ok) { Logger.log('Not read: ' + JSON.stringify(r)); return; }
  if (!r.items.length) { Logger.log(asin + ' is not found on amazon.com — set Script Property COMP_TEST_ASIN to a competitor ASIN and run again'); return; }
  var it = r.items[0];
  Logger.log(it.asin + ' · ' + it.title.slice(0, 80) + ' · pictures: ' + it.imgN + ' (null = the update is NOT pasted) · dims: ' + JSON.stringify(it.dims)
    + ' · attributes: ' + Object.keys(it.attributes).length);
}
```

## ListingAI.gs

### 4 · ListingAI.gs — New task mix_rewrite (in the AI_TASKS list, before "Follow the family")

Find (Ctrl+F the first line, then select exactly these lines):

```js
// Create Listing "Follow the family" (2 Dec 2026): a new child in its family's format — the model sibling's text with only this child's facts
```

Replace them with:

```js
// Create Listing — THE MIX (9 Dec 2026): the page's sentences that came out too close to a competitor's, rewritten in new words (one small
// question, the fast model) — { items: [{ id, text }] } with the ids sent; the page checks each again and uses its own rules' if still close
AI_TASKS.mix_rewrite = { fast: true, effort: 'low', page: true, schema: aiObj_({ items: { type: 'array', items: aiObj_({ id: AI_STR, text: AI_STR }) }, why: AI_STR }) };
// Create Listing "Follow the family" (2 Dec 2026): a new child in its family's format — the model sibling's text with only this child's facts
```

### 5 · ListingAI.gs — The prompt — THE MIX and MIX REWRITE (after the WORDS OF THE TYPE lines)

Find (Ctrl+F the first line, then select exactly these lines):

```js
'   linen. Type-specific facts (handle drop, closure, insert included) only when FACTS gives them. Sellora rejects a text with one.',
'',
'THE WRITING (tasks new_listing and follow_family, 3 Dec 2026)
```

Replace them with:

```js
'   linen. Type-specific facts (handle drop, closure, insert included) only when FACTS gives them. Sellora rejects a text with one.',
'   THE MIX (FACTS.mix, 9 Dec 2026): FACTS.mix.points are the selling points the competitors make and how many of them make each',
'   (n of FACTS.mix.of). Build our bullets, highlights and description from the best of ALL of them — the most shared first, then the',
'   strongest single ones — told in our own words, with FACTS.ours\' facts only. FACTS.competitors also give highlights and the start',
'   of their description (their brand names already taken out). NEVER repeat a sentence of theirs, never 6 or more of their words in',
'   a row, never most of a sentence of theirs in another order; never a name in FACTS.mix.never.',
'',
'MIX REWRITE (task mix_rewrite, 9 Dec 2026): FACTS.items are sentences Sellora wrote that came out too close to a competitor\'s (text',
'   = ours, theirs = the competitor\'s, field = bullet / hl / desc). Rewrite each in NEW words: the same meaning and facts, about the',
'   same length, our warm and clear tone, FACTS.ours\' facts only — never 4 of their words in a row, never a name in FACTS.avoid,',
'   never a new claim. items = one entry per id given, with the same id; text = the new sentence only (no heading, no quotes).',
'',
'THE WRITING (tasks new_listing and follow_family, 3 Dec 2026)
```

### 6 · ListingAI.gs — The status reply — the models' prices

Find (Ctrl+F the first line, then select exactly these lines):

```js
    if (task === 'status') { var st = aiMonth_(); return { ok: true, ready: !!prop_('CLAUDE_API_KEY'), monthUsd: aiRound_(st.usd), limitUsd: st.limit, tasks: Object.keys(AI_TASKS) }; }
```

Replace them with:

```js
    // (9 Dec 2026) + the models' prices, for the page's "about $0.06" before a mix
    if (task === 'status') { var st = aiMonth_(); return { ok: true, ready: !!prop_('CLAUDE_API_KEY'), monthUsd: aiRound_(st.usd), limitUsd: st.limit, tasks: Object.keys(AI_TASKS), price: aiPriceNow_() }; }
```

### 7 · ListingAI.gs — new_listing facts — the competitors' highlights and description, the points (FACTS.mix)

Find (Ctrl+F the first line, then select exactly these lines):

```js
    var comps = (d.competitors || []).slice(0, 5).map(function (c) {
      return { title: aiCut_(c.t, 160), bullets: (c.b || []).slice(0, 5).map(function (x) { return aiCut_(x, 170); }), attributes: aiCut_(c.a, 240) };
    });
```

Replace them with:

```js
    var comps = (d.competitors || []).slice(0, 5).map(function (c) {
      // (9 Dec 2026) + their Item Highlights and the start of their description (the page took their brand names out)
      return { title: aiCut_(c.t, 160), highlights: aiCut_(c.h, 150), bullets: (c.b || []).slice(0, 5).map(function (x) { return aiCut_(x, 170); }), description: aiCut_(c.d, 300), attributes: aiCut_(c.a, 240) };
    });
    var mix = d.mix ? { of: aiNum_(d.mix.of), points: (d.mix.points || []).slice(0, 12).map(function (x) { return { p: aiCut_(x && x.p, 60), n: aiNum_(x && x.n) }; }).filter(function (x) { return x.p; }),
      never: (d.mix.never || []).slice(0, 20).map(function (w) { return aiCut_(w, 60); }).filter(Boolean) } : null;
```

### 8 · ListingAI.gs — mix_rewrite facts (new block after new_listing's)

Find (Ctrl+F the first line, then select exactly these lines):

```js
      facts: aiwFacts_(d.facts), ppc: aiwWords_(d.ppc), scout: aiwWords_(d.scout), themes: aiwWords_(d.themes),
      heads: (d.heads || []).slice(0, 10).map(function (h) { return aiCut_(h, 40); }) } };
  }
```

Replace them with:

```js
      facts: aiwFacts_(d.facts), ppc: aiwWords_(d.ppc), scout: aiwWords_(d.scout), themes: aiwWords_(d.themes),
      heads: (d.heads || []).slice(0, 10).map(function (h) { return aiCut_(h, 40); }), mix: mix } };
  }
  if (task === 'mix_rewrite') {
    var mi = (d.items || []).slice(0, 12).map(function (x) { return { id: aiCut_(x && x.id, 10), text: aiCut_(x && x.text, 400), theirs: aiCut_(x && x.theirs, 300), field: aiCut_(x && x.field, 10) }; })
      .filter(function (x) { return x.id && x.text; });
    if (!mi.length) return { ok: false, reason: 'No sentence to rewrite' };
    var mo = d.ours || {};
    return { ok: true, pt: '', facts: { brand: label, items: mi, ours: { product: aiCut_(mo.product, 60), colour: aiCut_(mo.colour, 60), size: aiCut_(mo.size, 40), material: aiCut_(mo.material, 60) },
      avoid: (d.avoid || []).slice(0, 30).map(function (w) { return aiCut_(w, 60); }).filter(Boolean) } };
  }
```

### 9 · ListingAI.gs — mix_rewrite answer (new block before follow_family's)

Find (Ctrl+F the first line, then select exactly these lines):

```js
  if (task === 'follow_family') {
    var hs = f.heads || [];
```

Replace them with:

```js
  if (task === 'mix_rewrite') {
    var ids = {};
    (f.items || []).forEach(function (x) { ids[x.id] = 1; });
    var mx = (j.items || []).filter(function (x) { return x && ids[String(x.id)]; }).slice(0, 12).map(function (x) { return { id: String(x.id), text: line(x.text, 450) }; })
      .filter(function (x) { return x.text; });
    return mx.length ? { ok: true, result: { items: mx } } : { ok: false, reason: 'The AI rewrote no sentence' };
  }
  if (task === 'follow_family') {
    var hs = f.heads || [];
```

### 10 · ListingAI.gs — aiPriceNow_ and the test function aiMixTest (before aiStatus)

Find (Ctrl+F the first line, then select exactly these lines):

```js
/** Whether AI is set up, the models, and this month's spend against the limit. */
function aiStatus() {
```

Replace them with:

```js
/** (9 Dec 2026) The models' prices now (US $ per million tokens: [input, output, cache read]) — the status reply's, for the page's cost line. */
function aiPriceNow_() {
  var main = prop_('AI_MODEL') || 'claude-sonnet-5-5', fast = prop_('AI_MODEL_FAST') || 'claude-haiku-5-5';
  var at = function (m) { return AI_PRICE[m] || AI_PRICE[String(m).replace(/-\d{8}$/, '')] || AI_PRICE_UNKNOWN; };
  return { main: at(main), fast: at(fast), models: { main: main, fast: fast } };
}
/** (9 Dec 2026) After pasting: the status reply has the prices and mix_rewrite; one small mix_rewrite question (about $0.002). */
function aiMixTest() {
  var st = aiAsk_({ task: 'status' });
  Logger.log('status: tasks include mix_rewrite = ' + (st.tasks || []).indexOf('mix_rewrite') + ' (−1 = NOT pasted) · price = ' + JSON.stringify(st.price));
  var d = { items: [{ id: '0', text: 'Made from soft and breathable cotton that feels gentle to the touch every day.', theirs: 'Made from soft and breathable cotton that feels gentle to the touch.', field: 'bullet' }],
    ours: { product: 'Tablecloth', colour: 'Indigo', size: '60x90', material: '100% Cotton' }, avoid: ['Bedsure'] };
  var r = aiAsk_({ task: 'mix_rewrite', brand: 'SP', d: JSON.stringify(d) });
  Logger.log(JSON.stringify(r, null, 2));
}
/** Whether AI is set up, the models, and this month's spend against the limit. */
function aiStatus() {
```

## Test after pasting (in the Apps Script editor)

1. Pick **lcreateCompTest** in the function list and click **Run**. To use your own competitor ASIN, first set the Script Property `COMP_TEST_ASIN`. This only reads; nothing is sent to Amazon.
   - **Good:** the log shows `pictures: 7` (any number) and `dims: {"weight":{…},"length":{…},…}`.
   - **Not pasted:** `pictures: null` means edit 1 or 2 is missing.
2. Pick **aiMixTest** and click **Run**. It asks one small mix_rewrite question, about $0.002.
   - **Good:** the first line shows `mix_rewrite` at a position that is not −1, and `price = {"main":[2,10,0.1],"fast":[0.1,0.5,0.01],…}`. The answer shows `"ok": true` and `items[0].text` is a new sentence.
   - **"AI not set up yet":** the Script Property `CLAUDE_API_KEY` is not set.
3. In Sellora, open a NEW browser tab (Sellora remembers the AI status for each tab, so a reload of an open tab still shows "AI mix needs the backend update"), then open Create Listing → New listing.
   - The ✨ Mix button now shows "about $0.06 · this month $… of $…".
   - Fetch lists the picture count for each competitor.

## A · The whole of lcreateComp_ (only if the editor does not have it)

```js
/* ============================================================================================
 * CREATE LISTING "B · NEW — FROM COMPETITORS" (30 Nov 2026) — READ-ONLY. One Code.gs doGet line, beside ?lfix=cat:
 *     if (p.lfix === 'comp') return json_(lcreateComp_(p));
 *   GET ?lfix=comp&brand=SP|CPC&asins=A,B,… (1–5 ASINs of OTHER sellers) → { ok, items: [{ asin, title, brand, pt, browse, path, rank: { r, c },
 *   price, attributes }], notFound: [] }. Catalog Items (attributes, summaries, salesRanks, productTypes, classifications) and the buy-box
 *   price (Research.gs pricesForAsins_). Their A+ and Amazon's "Top highlights" are not in any API — never read. Nothing is sent.
 * ============================================================================================ */
function lcreateComp_(p) {
  setBrand_(p.brand);
  var asins = String(p.asins || '').split(',').map(function (s) { return s.trim().toUpperCase(); })
    .filter(function (s, i, a) { return /^[A-Z0-9]{10}$/.test(s) && a.indexOf(s) === i; }).slice(0, 5);
  if (!asins.length) return { ok: false, error: 'Give 1 to 5 ASINs.' };
  var r = limgSp_('/catalog/2022-04-01/items?marketplaceIds=' + marketplaceId_() + '&identifiers=' + asins.join(',')
    + '&identifiersType=ASIN&pageSize=20&includedData=attributes,summaries,salesRanks,productTypes,classifications,images,dimensions', 'get');
  if (r.code >= 300) return limgErr_(r, 'Reading the competitors');
  var prices = {};
  try { prices = pricesForAsins_(asins) || {}; } catch (e) { prices = {}; }
  var seen = {};
  var items = (r.body.items || []).map(function (it) {
    seen[it.asin] = 1;
    var s = (it.summaries || [])[0] || {};
    var pt = ((it.productTypes || [])[0] || {}).productType || '';
    var sr = (it.salesRanks || [])[0] || {};
    var rk = (sr.classificationRanks || [])[0] || (sr.displayGroupRanks || [])[0] || null;
    var cl = (((it.classifications || [])[0] || {}).classifications || [])[0] || null;
    var path = [];
    for (var n = cl; n && path.length < 8; n = n.parent) path.unshift(n.displayName || '');
    var attrs = {};
    Object.keys(it.attributes || {}).forEach(function (k) { if (!/image|locator/.test(k)) attrs[k] = (it.attributes[k] || []).slice(0, 10); });
    // (9 Dec 2026) the number of pictures (each variant once: MAIN, PT01 …) and the catalogue's measured weight / dimensions
    var vs = {};
    (((it.images || [])[0] || {}).images || []).forEach(function (im) { if (im && im.variant) vs[im.variant] = 1; });
    var dm = ((it.dimensions || [])[0] || {}).item || {};
    return { asin: it.asin, title: s.itemName || '', brand: s.brand || s.brandName || '', pt: pt,
      browse: (s.browseClassification && s.browseClassification.displayName) || (cl && cl.displayName) || '', path: path.filter(Boolean).join(' › '),
      rank: rk ? { r: Number(rk.rank) || 0, c: rk.title || '' } : null, price: Number(prices[it.asin]) || 0, attributes: attrs,
      imgN: (it.images || []).length ? Object.keys(vs).length : null,
      dims: { weight: dm.weight || null, length: dm.length || null, width: dm.width || null, height: dm.height || null } };
  });
  return { ok: true, items: items, notFound: asins.filter(function (a) { return !seen[a]; }) };
}
/** (9 Dec 2026) After pasting: one competitor read (READ-ONLY) — its number of pictures and measured weight / dimensions. Any competitor
 *  ASIN: Script Property COMP_TEST_ASIN, else the example below. */
function lcreateCompTest() {
  var asin = prop_('COMP_TEST_ASIN') || 'B07YD4XCT3';
  var r = lcreateComp_({ brand: 'SP', asins: asin });
  if (!r.ok) { Logger.log('Not read: ' + JSON.stringify(r)); return; }
  if (!r.items.length) { Logger.log(asin + ' is not found on amazon.com — set Script Property COMP_TEST_ASIN to a competitor ASIN and run again'); return; }
  var it = r.items[0];
  Logger.log(it.asin + ' · ' + it.title.slice(0, 80) + ' · pictures: ' + it.imgN + ' (null = the update is NOT pasted) · dims: ' + JSON.stringify(it.dims)
    + ' · attributes: ' + Object.keys(it.attributes).length);
}
```

---

## Part 2 — 9 Dec 2026 (later the same day) · What's true for OUR product

One file changes: **ListingAI.gs**. Paste it yourself in the Apps Script editor — never `clasp push`. The repo's Pricing-API/ListingAI.gs already has it.

**Until this is pasted the page still works:**
- "What's true for OUR product?" works: the points you tick are our facts for every check, and the points you don't tick are never claimed.
- ✨ Mix already gets the ticked points as its selling points (FACTS.mix.points), and the unticked ones go first in the words to avoid.
- A sentence of the AI's that says something unticked is rewritten by the AI only after this paste. Until then it is taken out, and the bullet is filled from the ticked points.

### Before you start — check what the editor has

In **ListingAI.gs** search for `MIX REWRITE (task mix_rewrite, 9 Dec 2026)`.
- **Found** → Part 1 is pasted. Now search for `WHAT IS TRUE (9 Dec 2026, 2nd)`:
  - **Not found** → do edits 11–17 below.
  - **Found** → Part 2 is already pasted; nothing to do.
- **Not found** → do Part 1 (edits 4–10) first, then edits 11–17. Or select all of ListingAI.gs in the editor and replace it with the whole of the repo's **Pricing-API/ListingAI.gs**. That covers both parts.

Each "Find" block must appear exactly once. Do the edits in this order, then **Save** (Ctrl+S) and **Deploy → Manage deployments → Edit → New version → Deploy**.

### 11 · ListingAI.gs — The prompt — WHAT IS TRUE (after the THE MIX lines)

Find (Ctrl+F the first line, then select exactly these lines):

```js
'   a row, never most of a sentence of theirs in another order; never a name in FACTS.mix.never.',
```

Replace them with:

```js
'   a row, never most of a sentence of theirs in another order; never a name in FACTS.mix.never.',
'   WHAT IS TRUE (9 Dec 2026, 2nd): FACTS.ours.features are the points the person ticked as TRUE of our product — the ONLY',
'   features to claim (with the typed facts); FACTS.mix.points are then those same points. FACTS.mix.notOurs are points the',
'   competitors make that are NOT true of ours — never claim them, not even in other words.',
```

### 12 · ListingAI.gs — The prompt — MIX REWRITE: the claims to drop

Find (Ctrl+F the first line, then select exactly these lines):

```js
'   never a new claim. items = one entry per id given, with the same id; text = the new sentence only (no heading, no quotes).',
```

Replace them with:

```js
'   never a new claim. items = one entry per id given, with the same id; text = the new sentence only (no heading, no quotes).',
'   An item with drop: those claims are NOT true of ours — rewrite the sentence WITHOUT them, saying a true point from',
'   FACTS.ours.features instead when it fits; theirs is empty then.',
```

### 13 · ListingAI.gs — new_listing facts — ours.features (the points ticked)

Find (Ctrl+F the first line, then select exactly these lines):

```js
      textile: o.textile !== false };          // the page says whether the product type is one of our textiles (a page from before: a textile)
```

Replace them with:

```js
      textile: o.textile !== false,          // the page says whether the product type is one of our textiles (a page from before: a textile)
      features: (o.features || []).slice(0, 20).map(function (x) { return aiCut_(x, 60); }).filter(Boolean) };   // (9 Dec 2026, 2nd) the points ticked as TRUE of ours
```

### 14 · ListingAI.gs — new_listing facts — mix.notOurs (the points not ticked)

Find (Ctrl+F the first line, then select exactly these lines):

```js
      never: (d.mix.never || []).slice(0, 20).map(function (w) { return aiCut_(w, 60); }).filter(Boolean) } : null;
```

Replace them with:

```js
      never: (d.mix.never || []).slice(0, 20).map(function (w) { return aiCut_(w, 60); }).filter(Boolean),
      notOurs: (d.mix.notOurs || []).slice(0, 20).map(function (w) { return aiCut_(w, 60); }).filter(Boolean) } : null;   // (9 Dec 2026, 2nd) not true of ours
```

### 15 · ListingAI.gs — mix_rewrite facts — each sentence's drop

Find (Ctrl+F the first line, then select exactly these lines):

```js
    var mi = (d.items || []).slice(0, 12).map(function (x) { return { id: aiCut_(x && x.id, 10), text: aiCut_(x && x.text, 400), theirs: aiCut_(x && x.theirs, 300), field: aiCut_(x && x.field, 10) }; })
```

Replace them with:

```js
    var mi = (d.items || []).slice(0, 12).map(function (x) { return { id: aiCut_(x && x.id, 10), text: aiCut_(x && x.text, 400), theirs: aiCut_(x && x.theirs, 300), field: aiCut_(x && x.field, 10),
      drop: ((x && x.drop) || []).slice(0, 6).map(function (w) { return aiCut_(w, 40); }).filter(Boolean) }; })   // (9 Dec 2026, 2nd) claims not true of ours
```

### 16 · ListingAI.gs — mix_rewrite facts — ours.features

Find (Ctrl+F the first line, then select exactly these lines):

```js
    return { ok: true, pt: '', facts: { brand: label, items: mi, ours: { product: aiCut_(mo.product, 60), colour: aiCut_(mo.colour, 60), size: aiCut_(mo.size, 40), material: aiCut_(mo.material, 60) },
```

Replace them with:

```js
    return { ok: true, pt: '', facts: { brand: label, items: mi, ours: { product: aiCut_(mo.product, 60), colour: aiCut_(mo.colour, 60), size: aiCut_(mo.size, 40), material: aiCut_(mo.material, 60),
      features: (mo.features || []).slice(0, 20).map(function (x) { return aiCut_(x, 60); }).filter(Boolean) },
```

### 17 · ListingAI.gs — The test function aiTruthTest (after aiMixTest)

Find (Ctrl+F the first line, then select exactly these lines):

```js
  var r = aiAsk_({ task: 'mix_rewrite', brand: 'SP', d: JSON.stringify(d) });
  Logger.log(JSON.stringify(r, null, 2));
}
```

Replace them with:

```js
  var r = aiAsk_({ task: 'mix_rewrite', brand: 'SP', d: JSON.stringify(d) });
  Logger.log(JSON.stringify(r, null, 2));
}
/** (9 Dec 2026, 2nd) After pasting: a mix_rewrite with claims to drop (about $0.002) — the new sentence must not say them. */
function aiTruthTest() {
  var d = { items: [{ id: '0', text: 'The padded collar and lace-up closure hug the ankle on long walks.', theirs: '', field: 'bullet', drop: ['padded', 'lace-up closure'] }],
    ours: { product: 'Running Shoes', colour: 'Black', size: '8', material: 'Mesh', features: ['non-slip sole', 'cushioned insole', 'arch support'] }, avoid: [] };
  var r = aiAsk_({ task: 'mix_rewrite', brand: 'SP', d: JSON.stringify(d) });
  var t = r && r.ok && r.result && r.result.items && r.result.items[0] ? r.result.items[0].text : '';
  Logger.log((t && !/padded|lace/i.test(t) ? 'OK — the claims are gone: ' : 'CHECK — ') + JSON.stringify(r, null, 2));
}
```

### Test after pasting Part 2 (in the Apps Script editor)

1. Choose the function **aiTruthTest** in the toolbar and click **Run**. It sends one small mix_rewrite question, about $0.002.
2. **View → Logs** should start with `OK — the claims are gone:`, and the new sentence should not say "padded" or "lace". `CHECK —` means an edit is missing: search again for `WHAT IS TRUE (9 Dec 2026, 2nd)` and `drop: ((x && x.drop)`.
3. Open the page in a **new browser tab**. Create Listing → New listing → Fetch 3 competitors → tick what's true → ✨ Mix. Open "Why it changed": the facts-only lines say "rewritten by the AI".
