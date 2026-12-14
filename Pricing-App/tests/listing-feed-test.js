/* Create Listing — "Send to Amazon" as JSON (listing-feed.js, 1 Dec 2026), on Amazon's real TABLECLOTH template structure.
 * The JSON is built from the very cells of the flat file (field code = attribute path); the values go as the template words them and the
 * BACKEND converts them with the schema (tests/listing-feed-gs-test.js). Here: the JSON's shape, PATCH for an imported row on Partial
 * Update, PUT for new rows / a Full Update, 20 rows or fewer one by one / more as one feed, Check with Amazon before Send (and only after
 * Check rows), the rows must be the ones Amazon checked, "Yes — send", the test site never sends, the feed's report.
 *   node tests/listing-feed-test.js */
const { stockFile, ROWS, setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const MK = 'ATVPDKIKX0DER';
const STOCK = new Uint8Array(stockFile(ROWS));

// the backend's answers (Pricing-API ListingFeed.gs): a check, a send, a feed
const POSTS = [];
let answer = null;
const post = b => { POSTS.push(JSON.parse(JSON.stringify(b))); return answer ? answer(b) : { ok: true }; };
const checked = b => ({ ok: true, previewOnly: true, way: b.rows.length > 20 ? 'feed' : 'items', rows: b.rows.map(r => ({ sku: r.sku, op: r.op, ok: true, status: 'VALID', problems: [], issues: [], json: { productType: b.productType, attributes: { country_of_origin: [{ value: 'IN' }] } } })) });

async function newListing(o) {
  const C = await setup(Object.assign({ tab: 'new', post }, o || {}));
  Object.assign(C.cwWb(), { method: 'block', brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: (o && o.colours) || 'Autumn Vine = 043', sizes: (o && o.sizes) || '132 Round\n90 Round', price: '39.99' });
  C.cwSync(); await C.cnGenerate(); await C.cnUse();
  await C.cwClick({ dataset: { cw: 'next' }, disabled: false });
  // (2 Dec 2026) round sizes now get our stock file's codes (90 Round → 6R), and CPC043-6R / -12R are real listings in this stock file: this
  // made-up family writes the diameter (the Round sizes box) so its SKUs stay CPC043-132 / CPC043-90
  Object.assign(C.ffS(), { prefix: 'CPC', parentSku: 'CPC-P', exempt: true, qty: '5', fulfil: (o && o.fulfil) || 'FBM', round: '90=90, 132=132' }); C.ffMakeSkus();     // SKUs typed (2 Dec 2026)
  // FBM: the template's rules ask the package and the shipping template (facts typed for the whole file)
  const tp = C.getFF().tpl.TABLECLOTH, pk = re => tp.cols.find(c => re.test(c.name)).name;
  Object.assign(C.ffS().fills, { [pk(/^item_package_dimensions.*length.value$/)]: '18', [pk(/^item_package_dimensions.*width.value$/)]: '12', [pk(/^item_package_dimensions.*height.value$/)]: '2', [pk(/^item_package_weight.*#1.value$/)]: '1.6', [pk(/^merchant_shipping_group.marketplace_id=ATVPDKIKX0DER/)]: 'Migrated Template' });
  // Excel shows Style / Occasion / Pattern red: chosen in "Fill for all rows" (Sellora only suggests them)
  Object.assign(C.ffS().fills, { [pk(/^style\[/)]: 'Farmhouse', [pk(/^occasion_type.*#1\.value$/)]: 'Party', [pk(/^pattern\[/)]: 'Floral' });
  C.ffChanged(); await wait(10);
  return C;
}
const html = C => { C.clDraw(); return C.el('clPane').innerHTML; };

(async () => {
  console.log('== the JSON, from the flat file\'s own cells ==');
  const N = await newListing();
  const b = N.jfBuild();
  ok('3 rows (parent + 2) → one by one (20 or fewer); product type TABLECLOTH', !b.error && b.rows.length === 3 && b.way === 'items' && b.productType === 'TABLECLOTH', b.error);
  const [par, kid] = b.rows, a = kid.attributes;
  ok('the parent: PUT, LISTING_PRODUCT_ONLY (no offer); a child: PUT, LISTING', par.op === 'put' && par.requirements === 'LISTING_PRODUCT_ONLY' && kid.op === 'put' && kid.requirements === 'LISTING' && !par.attributes.purchasable_offer);
  ok('field code → path: item_name[marketplace_id=…][language_tag=en_US]#1.value → item_name: [{ marketplace_id, language_tag, value }]', JSON.stringify(a.item_name) === JSON.stringify([{ marketplace_id: MK, language_tag: 'en_US', value: 'CPC Autumn Vine Hand Block Print Round 100% Cotton Tablecloth 132 Inch' }]), JSON.stringify(a.item_name));
  ok('…bullet_point #1…#5 → an array of 5 (our rules: one per fact — 2 Dec 2026); the colour, size "132 Inch Round", shape', a.bullet_point.length === 5 && a.bullet_point.every(x => x.language_tag === 'en_US' && x.value) && a.color[0].value === 'Autumn Vine' && a.size[0].value === '132 Inch Round' && a.item_shape[0].value === 'Round');
  ok('…the price, 4 levels down: purchasable_offer [{ marketplace_id, audience ALL, currency USD, our_price [{ schedule [{ value_with_tax }] }] }] — only Amazon US; + Minimum Seller Allowed Price 1.00 and the Business (B2B) offer 39.99 − 15 % = 33.99 as its own offer (2 Dec 2026)',
    JSON.stringify(a.purchasable_offer) === JSON.stringify([{ marketplace_id: MK, audience: 'ALL', our_price: [{ schedule: [{ value_with_tax: '39.99' }] }], minimum_seller_allowed_price: [{ schedule: [{ value_with_tax: '1.00' }] }], currency: 'USD' },
      { marketplace_id: MK, audience: 'B2B', our_price: [{ schedule: [{ value_with_tax: '33.99' }] }], currency: 'USD' }]), JSON.stringify(a.purchasable_offer));
  ok('…stock (FBM): fulfillment_availability [{ channel "Fulfillment by Merchant (Default)" (the template\'s words — the backend converts), quantity 5 }]; the family: parentage Child, parent CPC-P as a variation, theme SIZE', JSON.stringify(a.fulfillment_availability) === '[{"fulfillment_channel_code":"Fulfillment by Merchant (Default)","quantity":"5"}]' && a.parentage_level[0].value === 'Child'
    && JSON.stringify(a.child_parent_sku_relationship) === JSON.stringify([{ marketplace_id: MK, parent_sku: 'CPC-P', child_relationship_type: 'variation' }]) && a.variation_theme[0].name === 'SIZE');
  ok('…our defaults go too (as the template words them: the backend converts them): India, batteries No, DG Not Applicable, Safety Attestation Yes', a.country_of_origin[0].value === 'India' && a.batteries_required[0].value === 'No' && a.supplier_declared_dg_hz_regulation[0].value === 'Not Applicable' && a.gpsr_safety_attestation[0].value === 'Yes');
  ok('…GTIN-exempt → supplier_declared_has_product_identifier_exemption (not the template\'s amzn1.volt.ca columns, which are not Amazon attributes)', a.supplier_declared_has_product_identifier_exemption[0].value === 'Yes' && !Object.keys(a).some(k => /amzn1|volt/.test(k)));
  ok('…never the SKU / product type / Listing Action as attributes, nothing of Brazil / Mexico / B2B', !a.contribution_sku && !a.product_type && !a['::record_action'] && !JSON.stringify(a).includes('A2Q3Y263D00KWC') && !JSON.stringify(a).includes('A1AM78C64UM0Y8') && a.purchasable_offer.filter(o => o.audience === 'B2B').length === 1);

  console.log('== imported rows: PATCH (Partial Update) — only what is filled; Full Update → PUT ==');
  {
    const C = await setup({ tab: 'new', post });
    await C.sfUpload(file('stock.xlsx', STOCK));
    C.SF.pick.add(C.sfFamilies().find(f => /^CPC · Autumn Vine/.test(f.name)).key);
    await C.sfUse(); C.cwWb().method = 'block'; C.cwSync(); await C.cnGenerate(); await C.cnUse();
    C.getCL().step = 3;
    const ib = C.jfBuild(), r6 = ib.rows.find(r => r.sku === 'CPC043-6R'), r12 = ib.rows.find(r => r.sku === 'CPC043-12R');
    ok('6 rows, all PATCH (Partial Update), the file\'s SKUs; no parent row', ib.rows.length === 6 && ib.rows.every(r => r.op === 'patch') && !ib.rows.some(r => r.requirements === 'LISTING_PRODUCT_ONLY'));
    ok('CPC043-6R (Amazon has its title, bullets, colour, size, price): its PATCH carries none of them; no product id (the listing exists)', !r6.attributes.item_name && !r6.attributes.bullet_point && !r6.attributes.color && !r6.attributes.size && !r6.attributes.purchasable_offer && !r6.attributes.merchant_suggested_asin, Object.keys(r6.attributes).join(', '));
    ok('CPC043-12R (nothing in our cache): the new title, colour, size, the parent link (CPC-RT-P, COLOR/SIZE)', /132 Inch$/.test(r12.attributes.item_name[0].value) && r12.attributes.size[0].value === '132 Inch Round' && r12.attributes.child_parent_sku_relationship[0].parent_sku === 'CPC-RT-P' && r12.attributes.variation_theme[0].name === 'COLOR/SIZE');
    const row6 = C.ffRows().find(r => r.sku === 'CPC043-6R');
    C.ffInput({ dataset: { ffCell: row6.key, ffF: 'action' }, value: 'full', type: 'radio', checked: true });
    await wait(10);
    const f6 = C.jfBuild().rows.find(r => r.sku === 'CPC043-6R');
    ok('Full update chosen for CPC043-6R → PUT with replace (the backend lets it overwrite), its ASIN as merchant_suggested_asin, Amazon\'s own title and pictures written back', f6.op === 'put' && f6.replace && f6.attributes.merchant_suggested_asin[0].value === 'B0HB56FWHC'
      && f6.attributes.item_name[0].value === 'CPC Autumn Vine Hand Block Print Round Tablecloth 90 Inch' && /^https:\/\/m\.media-amazon\.com\//.test(f6.attributes.main_product_image_locator[0].media_location), JSON.stringify(f6.attributes.main_product_image_locator));
  }

  console.log('== more than 20 rows → one JSON_LISTINGS_FEED ==');
  {
    const F = await newListing({ colours: 'Autumn Vine = 043\nRustic Brown = 040\nOlive Bloom = 036\nAzure Regal = 038\nLotus Meadow = 034', sizes: '132 Round\n120 Round\n110 Round\n90 Round\n60 Round' });
    const fb = F.jfBuild();
    ok('5 colours × 5 sizes + the parent = 26 rows → "feed"', fb.rows.length === 26 && fb.way === 'feed');
    ok('…the card says so: "26 rows → one JSON_LISTINGS_FEED (more than 20 rows)"', /26 rows → one JSON_LISTINGS_FEED \(more than 20 rows\)/.test(strip(html(F))));
  }

  console.log('== Check with Amazon → Send (only after Check rows, the same rows, "Yes — send") ==');
  {
    POSTS.length = 0;
    let h = html(N);
    ok('before Check rows: "Check with Amazon" disabled, "Check rows first"', /data-jf="check"[^>]*disabled/.test(h) && /Check rows first/.test(strip(h.slice(h.indexOf('id="jfBox"')))));
    const keepPrice = N.getCL().price;
    N.getCL().price = ''; N.ffChanged(); await wait(10);
    await N.jfSend(false);
    ok('…called with a Check rows error (no price): nothing goes to the backend — "Check rows found 2 errors — fix them first."', POSTS.length === 0 && /^Check rows found \d+ errors? — fix them first\.$/.test(N.JF.msg), N.JF.msg);
    N.getCL().price = keepPrice; N.ffChanged(); await wait(10);
    POSTS.length = 0;
    N.ffCheck();
    answer = b => (b.apply ? { ok: true, sent: true, way: 'items', rows: b.rows.map(r => ({ sku: r.sku, op: r.op, ok: true, status: 'VALID', problems: [], issues: [], sent: { ok: true, sentStatus: 'ACCEPTED', submissionId: 'sub-' + r.sku } })) } : checked(b));
    await N.jfClick({ dataset: { jf: 'check' } });
    ok('"Check with Amazon": ONE POST {lfeed: send, apply: false, brand CPC, productType, the 3 rows}', POSTS.length === 1 && POSTS[0].lfeed === 'send' && POSTS[0].apply === false && POSTS[0].brand === 'CPC' && POSTS[0].productType === 'TABLECLOTH' && POSTS[0].rows.length === 3);
    h = html(N);
    ok('…"✓ Amazon\'s check: every row would be accepted (3). Nothing has changed yet." + each row with the JSON Amazon checked; "Send 3 rows to Amazon"', /✓ Amazon's check: every row would be accepted \(3\)\. Nothing has changed yet\./.test(strip(h)) && /<details class="jf-json"><summary>The JSON Amazon checked<\/summary>/.test(h) && /data-jf="ask"[^>]*>Send 3 rows to Amazon/.test(h));
    await N.jfClick({ dataset: { jf: 'ask' } });
    h = html(N);
    ok('"Send 3 rows" asks first: "Send 3 rows to Amazon now?" — "Yes — send 3" / Cancel; nothing sent yet', /Send 3 rows to Amazon now\?/.test(strip(h)) && /data-jf="send"[^>]*>Yes — send 3/.test(h) && POSTS.length === 1);
    N.ffS().price['90 round'] = '41.99'; N.ffChanged(); await wait(10); N.ffCheck();
    await N.jfClick({ dataset: { jf: 'send' } });
    ok('a price changed after the check: NOT sent — "The rows changed since Amazon checked them — Check with Amazon again."', POSTS.length === 1 && /The rows changed since Amazon checked them/.test(N.JF.msg), N.JF.msg);
    await N.jfClick({ dataset: { jf: 'check' } });
    await N.jfClick({ dataset: { jf: 'ask' } });
    await N.jfClick({ dataset: { jf: 'send' } });
    ok('checked again → Yes — send: POST apply: true with the same rows', POSTS.length === 3 && POSTS[2].apply === true && JSON.stringify(POSTS[2].rows) === JSON.stringify(POSTS[1].rows));
    h = html(N);
    ok('…"Sent — Amazon accepted all 3 rows." and each row ✓ ACCEPTED', /Sent — Amazon accepted all 3 rows\./.test(strip(h)) && (h.match(/✓ ACCEPTED/g) || []).length === 3);
  }

  console.log('== Amazon says no: the reasons per row; nothing to send ==');
  {
    POSTS.length = 0;
    const R = await newListing();
    R.ffCheck();
    answer = b => ({ ok: false, previewOnly: true, way: 'items', error: '1 of 3 rows would not be accepted — nothing was sent.', rows: b.rows.map((r, i) => ({ sku: r.sku, op: r.op, ok: i !== 1, status: i === 1 ? 'INVALID' : 'VALID', problems: i === 1 ? ['country_of_origin.value: "Atlantis" is not a value Amazon allows'] : [], issues: [] })) });
    await R.jfClick({ dataset: { jf: 'check' } });
    const h = html(R);
    ok('"1 of 3 rows would not be accepted — nothing was sent." · the row ✕ with its reason · no Send button', /1 of 3 rows would not be accepted — nothing was sent\./.test(strip(h)) && /✕<\/b> <span class="ui-mono">CPC043-132/.test(h) && /"Atlantis" is not a value Amazon allows/.test(strip(h)) && !/data-jf="ask"/.test(h));
  }

  console.log('== more than 20: the feed and its report ==');
  {
    POSTS.length = 0;
    const F = await newListing({ colours: 'Autumn Vine = 043\nRustic Brown = 040\nOlive Bloom = 036\nAzure Regal = 038\nLotus Meadow = 034', sizes: '132 Round\n120 Round\n110 Round\n90 Round\n60 Round',
      ba: q => (q.lfeed === 'status' ? { ok: true, feedId: '987654', status: 'DONE', done: true, summary: { messagesProcessed: 26, messagesAccepted: 25, errors: 1 }, issues: [{ messageId: 3, severity: 'ERROR', message: 'The value for size is too long' }] } : {}) });
    F.ffCheck();
    answer = b => (b.apply ? { ok: true, sent: true, way: 'feed', feedId: '987654', rows: b.rows.map((r, i) => ({ sku: r.sku, op: r.op, ok: true, messageId: i + 1 })) } : checked(b));
    await F.jfClick({ dataset: { jf: 'check' } }); await F.jfClick({ dataset: { jf: 'ask' } }); await F.jfClick({ dataset: { jf: 'send' } });
    let h = html(F);
    ok('sent as one feed: "Sent as one JSON_LISTINGS_FEED (26 rows) — feed 987654. Amazon is processing it." + "Check status"', /Sent as one JSON_LISTINGS_FEED \(26 rows\) — feed 987654\. Amazon is processing it\./.test(strip(h)) && /data-jf="status"/.test(h));
    await F.jfClick({ dataset: { jf: 'status' } });
    h = html(F);
    const third = F.jfBuild().rows[2].sku;
    ok('"Check status": DONE, the summary, each issue by its row\'s SKU (message 3 → the 3rd row)', /Feed 987654<\/b> — DONE/.test(h) && /messagesAccepted 25/.test(h) && new RegExp(`${third}</span> The value for size is too long`).test(h), third);
  }

  console.log('== the test site never sends ==');
  {
    POSTS.length = 0;
    const T = await newListing({ window: { __TEST_ERP: true } });
    T.ffCheck();
    const h = html(T);
    ok('test site: "Would send 3 rows (test site) — nothing is sent to Amazon from here." and no Check / Send buttons', /Would send 3 rows \(test site\) — nothing is sent to Amazon from here\./.test(strip(h.slice(h.indexOf('id="jfBox"')))) && !/data-jf="check"/.test(h));
    ok('…with the JSON of one row (a child, PUT): its sku, product type, requirements LISTING and attributes', /<summary>The JSON of one row \(CPC043-132 · PUT\)/.test(h) && /&quot;requirements&quot;: &quot;LISTING&quot;/.test(h) && /&quot;item_name&quot;/.test(h));
    await T.jfSend(false); await T.jfSend(true);
    ok('…called anyway: no POST at all', POSTS.length === 0);
  }

  console.log('== Yes — send names the brand and Partial vs Full; fix and resend only what Amazon did not accept; a long check resumes; Sent listings ==');
  {
    POSTS.length = 0;
    const R = await newListing({ ba: q => (q.lfeed === 'log' ? { ok: true, rows: [{ at: '2026-12-01T10:15:00.000Z', by: 'vee@example.com', brand: 'CPC', pt: 'TABLECLOTH', way: 'items', n: 3, partial: 0, full: 3, result: '2 of 3 accepted', feedId: '', skus: 'CPC-P, CPC043-132, CPC043-90', each: [{ sku: 'CPC-P', op: 'put', ok: true, status: 'ACCEPTED' }, { sku: 'CPC043-90', op: 'put', ok: false, status: 'INVALID', msg: 'The value for size is too long' }] }] } : {}) });
    R.ffCheck();
    // the backend stops a long check at its time limit and answers { resume: n } — Sellora asks again from there
    let calls = 0;
    answer = b => { calls++; if (b.apply) return { ok: false, sent: true, way: 'items', error: '1 row(s) not accepted — see each row.', rows: b.rows.map((r, i) => ({ sku: r.sku, op: r.op, ok: true, sent: i === 2 ? { ok: false, error: 'Sending CPC043-90 — Amazon answered 400', sentStatus: 'INVALID' } : { ok: true, sentStatus: 'ACCEPTED' } })) };
      const all = checked(b); return b.from ? Object.assign(all, { rows: all.rows.slice(b.from) }) : Object.assign(all, { resume: 2, rows: all.rows.slice(0, 2) }); };
    await R.jfClick({ dataset: { jf: 'check' } });
    ok('a check that reached the time limit ({ resume: 2 }) goes on from row 2: two POSTs (from: 2), the answers joined — 3 rows checked', POSTS.length === 2 && POSTS[1].from === 2 && POSTS[1].apply === false && R.JF.res.rows.length === 3 && R.JF.res.ok);
    await R.jfClick({ dataset: { jf: 'ask' } });
    let h = html(R);
    ok('"Yes — send" names the rows, the brand and Partial vs Full: "Send 3 rows to Amazon now? Brand CPC · 0 Partial update … · 3 new or Full update"', /Send 3 rows to Amazon now\? Brand CPC · 0 Partial update \(only the filled columns change\) · 3 new or Full update \(the whole listing\)/.test(strip(h)));
    await R.jfClick({ dataset: { jf: 'send' } });
    h = html(R);
    ok('one row not accepted: its ✕ with Amazon\'s message, and "Fix and resend the 1 row Amazon did not accept"', /✕ INVALID/.test(strip(h)) && /Sending CPC043-90 — Amazon answered 400/.test(strip(h)) && /data-jf="resend" data-jf-skus="CPC043-90"[^>]*>Fix and resend the 1 row Amazon did not accept/.test(h));
    await R.jfClick({ dataset: { jf: 'resend', jfSkus: 'CPC043-90' } });
    h = html(R);
    ok('…resend: ONLY that row now ("Only the 1 row Amazon did not accept (CPC043-90) — fix them above, then Check with Amazon and Send"; All rows again)', R.jfBuild().rows.map(r => r.sku).join() === 'CPC043-90' && /Only the 1 row Amazon did not accept \(CPC043-90\)/.test(strip(h)) && /data-jf="all"/.test(h));
    POSTS.length = 0; answer = b => checked(b);
    await R.jfClick({ dataset: { jf: 'check' } });
    ok('…Check with Amazon sends only that row', POSTS.length === 1 && POSTS[0].rows.length === 1 && POSTS[0].rows[0].sku === 'CPC043-90');
    await R.jfClick({ dataset: { jf: 'all' } });
    ok('"All rows again": the 3 rows', R.jfBuild().rows.length === 3);
    await R.jfClick({ dataset: { jf: 'log' } });
    h = html(R);
    ok('"Sent listings" (the backend\'s log, GET lfeed=log): when, who, brand, product type, rows (Partial / Full), the result, each row — the one not accepted in red', /Sent listings — who sent what, when, and Amazon's answer/.test(strip(h)) && /vee · CPC TABLECLOTH · 3 rows \(0 Partial, 3 Full \/ new\) · one by one — 2 of 3 accepted/.test(strip(h)) && /<li class="err"><span class="ui-mono">CPC043-90<\/span> Full \/ new · INVALID — The value for size is too long/.test(h));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
