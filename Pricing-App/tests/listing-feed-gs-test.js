/* Pricing-API/ListingFeed.gs (1 Dec 2026, NOT deployed yet) in a sandbox: fake Apps Script services, a fake SP-API (Listings Items, Feeds)
 * and a Product Type Definitions schema shaped like Amazon's (enum + enumNames, booleans, numbers, the nested offer).
 *   node tests/listing-feed-gs-test.js
 * Every value converted with the schema (never the label text), Amazon's check (VALIDATION_PREVIEW) first, nothing sent with a problem,
 * ≤ 20 rows one by one (PATCH / PUT), > 20 one JSON_LISTINGS_FEED, a PUT over an existing SKU only on purpose, the feed's report. */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Pricing-API', 'ListingFeed.gs'), 'utf8');
const code = fs.readFileSync(path.join(__dirname, '..', '..', 'Pricing-API', 'Code.gs'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (x !== undefined ? ' — ' + String(x).slice(0, 900) : '')); } };
const MK = 'ATVPDKIKX0DER';

// Amazon's schema, as the Product Type Definitions API gives it (the parts these rows use)
const S = (props, req) => ({ type: 'array', items: { type: 'object', required: req || [], properties: Object.assign({ marketplace_id: { type: 'string' } }, props) } });
const LT = { language_tag: { type: 'string' } };
const SCHEMA = { properties: {
  item_name: S(Object.assign({ value: { type: 'string', maxLength: 200 } }, LT)),
  bullet_point: S(Object.assign({ value: { type: 'string' } }, LT)),
  color: S(Object.assign({ value: { type: 'string' }, standardized_values: { type: 'array', items: { type: 'string', enum: ['green', 'red'], enumNames: ['Green', 'Red'] } } }, LT)),
  size: S(Object.assign({ value: { type: 'string' } }, LT)),
  item_shape: S(Object.assign({ value: { type: 'string', enum: ['round', 'rectangular'], enumNames: ['Round', 'Rectangular'] } }, LT)),
  parentage_level: S({ value: { type: 'string', enum: ['child', 'parent'], enumNames: ['Child', 'Parent'] } }),
  child_parent_sku_relationship: S({ child_relationship_type: { type: 'string', enum: ['variation'], enumNames: ['Variation'] }, parent_sku: { type: 'string' } }),
  variation_theme: { type: 'array', items: { type: 'object', properties: { name: { type: 'string', enum: ['SIZE', 'COLOR/SIZE'], enumNames: ['SIZE', 'COLOR/SIZE'] } } } },
  item_type_keyword: S({ value: { type: 'string', enum: ['tablecloths'], enumNames: ['Tablecloths'] } }),
  country_of_origin: S({ value: { type: 'string', enum: ['IN', 'US'], enumNames: ['India', 'United States'] } }),
  supplier_declared_dg_hz_regulation: S({ value: { type: 'string', enum: ['ghs', 'not_applicable', 'unknown'], enumNames: ['GHS', 'Not Applicable', 'Unknown'] } }),
  batteries_required: S({ value: { type: 'boolean' } }),
  gpsr_safety_attestation: S({ value: { type: 'boolean' } }),
  compliance_printing_method: S({ value: { type: 'string', anyOf: [{ type: 'string' }, { enum: ['other_hand_printed', 'batik'], enumNames: ['Other Hand Printed', 'Hand Printed - Batik'] }] } }),
  condition_type: S({ value: { type: 'string', enum: ['new_new'], enumNames: ['New'] } }),
  fulfillment_availability: { type: 'array', items: { type: 'object', properties: { fulfillment_channel_code: { type: 'string' }, quantity: { type: 'integer' } } } },
  purchasable_offer: S({ audience: { type: 'string', enum: ['ALL', 'B2B'], enumNames: ['Sell on Amazon', 'Amazon Business'] }, currency: { type: 'string' },
    our_price: { type: 'array', items: { type: 'object', properties: { schedule: { type: 'array', items: { type: 'object', properties: { value_with_tax: { type: 'number' } } } } } } } }),
  merchant_suggested_asin: S({ value: { type: 'string' } }),
  supplier_declared_has_product_identifier_exemption: S({ value: { type: 'boolean' } }),
  main_product_image_locator: S({ media_location: { type: 'string' } }),
} };

function world(o) {
  o = o || {};
  const calls = [], uploads = [], logs = [], sleeps = [], props = {}, sheet = [];
  let clock = 1764570000000;
  const FakeDate = class extends Date { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } };
  const ctx = {
    setBrand_() {}, marketplaceId_: () => MK, ACTIVE_PREFIX: 'CPC', Date: FakeDate,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    SpreadsheetApp: { create: name => { props._made = name; return { getId: () => 'SHEET1', getSheetByName: () => null, insertSheet: () => ({ appendRow: r => sheet.push(r), setFrozenRows() {}, getLastRow: () => sheet.length, getRange: (r0, c0, n, w) => ({ getValues: () => sheet.slice(r0 - 1, r0 - 1 + n) }) }) }; },
      openById: () => ({ getSheetByName: () => ({ appendRow: r => sheet.push(r), getLastRow: () => sheet.length, getRange: (r0, c0, n, w) => ({ getValues: () => sheet.slice(r0 - 1, r0 - 1 + n) }) }) }) },
    lfixSchemaDoc_: pt => { calls.push({ schema: pt }); return { schema: SCHEMA }; },
    limgSeller_: () => 'A1SELLER',
    lfixIssue_: i => ({ severity: i.severity, code: i.code, message: i.message, attrs: i.attributeNames || [] }),
    lfixLog_: r => logs.push(r),
    limgErr_: (r, what) => ({ ok: false, status: r.code, error: what + ' — Amazon answered ' + r.code }),
    Utilities: { sleep: ms => sleeps.push(ms), ungzip: b => ({ getDataAsString: () => b.text }) },
    UrlFetchApp: { fetch: (url, opt) => {
      if (/upload/.test(url)) { uploads.push({ url, opt }); return { getResponseCode: () => 200 }; }
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify(o.report || {}), getBlob: () => ({ setContentType: () => ({ text: JSON.stringify(o.report || {}) }) }) };
    } },
    limgSp_: (p, m, body) => {
      calls.push({ p, m, body: body ? JSON.parse(JSON.stringify(body)) : null });
      const sku = decodeURIComponent((p.match(/items\/A1SELLER\/([^?]+)/) || [])[1] || '');
      if (/includedData=summaries/.test(p)) return (o.exists || []).includes(sku) ? { code: 200, body: { sku } } : { code: 404, body: {} };
      if (/^\/listings\//.test(p)) {
        const preview = /mode=VALIDATION_PREVIEW/.test(p);
        if ((o.amzError || []).includes(sku)) return { code: 200, body: { status: 'INVALID', issues: [{ severity: 'ERROR', code: '90220', message: `'brand' is required but not supplied.`, attributeNames: ['brand'] }] } };
        if (o.slow) clock += o.slow;                                   // each check takes this long (the 6-minute limit)
        return { code: 200, body: { status: preview ? 'VALID' : 'ACCEPTED', submissionId: preview ? '' : 'sub-' + sku, issues: [] } };
      }
      if (p === '/feeds/2021-06-30/documents' && m === 'post') return { code: 202, body: { feedDocumentId: 'doc-1', url: 'https://s3.test/upload/doc-1' } };
      if (p === '/feeds/2021-06-30/feeds' && m === 'post') return { code: 202, body: { feedId: '987654' } };
      if (/^\/feeds\/2021-06-30\/feeds\/987654$/.test(p)) return { code: 200, body: { processingStatus: o.feedStatus || 'DONE', resultFeedDocumentId: 'rep-1' } };
      if (/^\/feeds\/2021-06-30\/documents\/rep-1$/.test(p)) return { code: 200, body: { url: 'https://s3.test/report/rep-1', compressionAlgorithm: 'GZIP' } };
      return { code: 404, body: {} };
    },
  };
  const api = new Function(...Object.keys(ctx), src + '\n;return { lfeedSend_, lfeedStatus_, lfeedConvert_, lfeedLogRead_ };')(...Object.values(ctx));
  // doPost passes the person the backend confirmed (writerOf_): a signed-in one unless a test says otherwise
  const send = api.lfeedSend_;
  api.lfeedSend_ = (p, who) => send(p, who === undefined ? { email: 'vee@example.com' } : who);
  return Object.assign(api, { calls, uploads, logs, sleeps, props, sheet });
}
const E = v => ({ marketplace_id: MK, value: v });
const ROW = (sku, extra) => Object.assign({ sku, op: 'put', requirements: 'LISTING', attributes: {
  item_name: [{ marketplace_id: MK, language_tag: 'en_US', value: 'CPC Autumn Vine Hand Block Print Round Tablecloth 90 Inch' }],
  parentage_level: [E('Child')], child_parent_sku_relationship: [{ marketplace_id: MK, parent_sku: 'CPC-RT-P', child_relationship_type: 'variation' }], variation_theme: [{ name: 'COLOR/SIZE' }],
  item_shape: [{ marketplace_id: MK, language_tag: 'en_US', value: 'Round' }], item_type_keyword: [E('Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Tablecloths (tablecloths)')],
  country_of_origin: [E('India')], supplier_declared_dg_hz_regulation: [E('Not Applicable')], batteries_required: [E('No')], gpsr_safety_attestation: [E('Yes')],
  compliance_printing_method: [E('Other Hand Printed')], condition_type: [E('New')], fulfillment_availability: [{ quantity: '5', fulfillment_channel_code: 'DEFAULT' }],
  purchasable_offer: [{ marketplace_id: MK, audience: 'ALL', currency: 'USD', our_price: [{ schedule: [{ value_with_tax: '49.99' }] }] }],
  color: [{ marketplace_id: MK, language_tag: 'en_US', value: 'Autumn Vine', standardized_values: ['Green'] }],
  supplier_declared_has_product_identifier_exemption: [E('Yes')] } }, extra || {});

console.log('== the code lines and the file ==');
// the send line: doPost's shared `var who = writerOf_(p.idToken)` above it, or — in a Code.gs whose doPost has no shared who (dev after the
// 14 Dec 2026 reset) — the line checks the sign-in itself, like Plan my moves: { var feedWho = writerOf_(p.idToken); delete p.idToken; … }
const SEND_OK = (/\n {4}if \(p\.lfeed === 'send'\) return json_\(lfeedSend_\(p, who\)\);/.test(code) && code.indexOf('var who = writerOf_(p.idToken);') >= 0 && code.indexOf('var who = writerOf_(p.idToken);') < code.indexOf("if (p.lfeed === 'send')"))
  || /\n {4}if \(p\.lfeed === 'send'\) \{ var (\w+) = writerOf_\(p\.idToken\); delete p\.idToken; return json_\(lfeedSend_\(p, \1\)\); \}/.test(code);
ok('Code.gs: exactly three single lines (doPost send — with the signed-in person, doGet status, doGet log)', SEND_OK && /\n {4}if \(p\.lfeed === 'status'\) return json_\(lfeedStatus_\(p\)\);/.test(code) && /\n {4}if \(p\.lfeed === 'log'\) return json_\(lfeedLogRead_\(p\)\);/.test(code) && (code.match(/p\.lfeed ===/g) || []).length === 3);
ok('ListingFeed.gs is CRLF like the other .gs files', !/(^|[^\r])\n/.test(src));

console.log('== 1. every value converted with Amazon\'s schema — never the label text ==');
{
  const W = world();
  const c = W.lfeedConvert_(SCHEMA.properties, ROW('A').attributes, MK);
  const a = c.attributes;
  ok('no problem with the template\'s words', !c.problems.length, c.problems.join(' | '));
  ok('an allowed value by its NAME → Amazon\'s value: Child → child, Round → round, India → IN, Not Applicable → not_applicable, New → new_new, Other Hand Printed → other_hand_printed, Green → green',
    a.parentage_level[0].value === 'child' && a.item_shape[0].value === 'round' && a.country_of_origin[0].value === 'IN' && a.supplier_declared_dg_hz_regulation[0].value === 'not_applicable'
    && a.condition_type[0].value === 'new_new' && a.compliance_printing_method[0].value === 'other_hand_printed' && a.color[0].standardized_values[0] === 'green', JSON.stringify(a.parentage_level));
  ok('"… > Tablecloths (tablecloths)" → tablecloths (the code in brackets)', a.item_type_keyword[0].value === 'tablecloths');
  ok('Yes / No → true / false where the schema wants a yes/no (batteries, safety attestation, GTIN exemption)', a.batteries_required[0].value === false && a.gpsr_safety_attestation[0].value === true && a.supplier_declared_has_product_identifier_exemption[0].value === true);
  ok('numbers as numbers: price 49.99, quantity 5 (integer)', a.purchasable_offer[0].our_price[0].schedule[0].value_with_tax === 49.99 && a.fulfillment_availability[0].quantity === 5);
  ok('the rest as written: the title, the colour, language tag and marketplace kept', a.item_name[0].value.startsWith('CPC Autumn Vine') && a.item_name[0].language_tag === 'en_US' && a.color[0].value === 'Autumn Vine' && a.item_name[0].marketplace_id === MK);
  ok('no label text left anywhere Amazon has its own values', !/"(Child|Round|India|Not Applicable|New|Other Hand Printed|Green|Yes|No)"/.test(JSON.stringify(a)), JSON.stringify(a).match(/"(Child|Round|India|Not Applicable|New|Other Hand Printed|Green|Yes|No)"/));
  const bad = W.lfeedConvert_(SCHEMA.properties, { country_of_origin: [E('Atlantis')], batteries_required: [E('Maybe')], purchasable_offer: [{ marketplace_id: MK, audience: 'ALL', currency: 'USD', our_price: [{ schedule: [{ value_with_tax: 'free' }] }] }], weave_colour: [E('x')] }, MK);
  ok('a value the schema does not allow is a PROBLEM (said in words): not a country, not Yes / No, not a number, not an attribute', bad.problems.length === 4 && /country_of_origin\.value: "Atlantis" is not a value Amazon allows \(India, United States\)/.test(bad.problems.join('|')) && /"Maybe" is not Yes or No/.test(bad.problems.join('|')) && /"free" is not a number/.test(bad.problems.join('|')) && /weave_colour: not an attribute of this product type/.test(bad.problems.join('|')), bad.problems.join(' | '));
}

console.log('== 2. Amazon\'s check first; nothing sent with a problem ==');
{
  const W = world();
  const r = W.lfeedSend_({ brand: 'CPC', productType: 'tablecloth', rows: [ROW('CPC043-12R'), ROW('CPC043-6R', { op: 'patch', attributes: { item_name: ROW('x').attributes.item_name, country_of_origin: [E('India')] } })], apply: false });
  const lst = W.calls.filter(c => c.p && /^\/listings\//.test(c.p));
  ok('apply:false: the schema read once (TABLECLOTH), a new SKU checked new (summaries), then VALIDATION_PREVIEW for every row — nothing else', W.calls[0].schema === 'TABLECLOTH' && lst.filter(c => /VALIDATION_PREVIEW/.test(c.p)).length === 2 && lst.every(c => /VALIDATION_PREVIEW|includedData=summaries/.test(c.p)) && r.previewOnly && r.ok && r.way === 'items', JSON.stringify(lst.map(c => c.m + ' ' + c.p)));
  const pv = lst.filter(c => /VALIDATION_PREVIEW/.test(c.p));
  ok('the new row: PUT {productType, requirements LISTING, attributes (converted)}', pv[0].m === 'put' && pv[0].body.productType === 'TABLECLOTH' && pv[0].body.requirements === 'LISTING' && pv[0].body.attributes.country_of_origin[0].value === 'IN');
  ok('the Partial Update row: PATCH with one "replace" per attribute sent — nothing else changes', pv[1].m === 'patch' && JSON.stringify(pv[1].body.patches.map(x => x.op + ' ' + x.path)) === '["replace /attributes/item_name","replace /attributes/country_of_origin"]' && pv[1].body.patches[1].value[0].value === 'IN');
  ok('…each row\'s JSON comes back to be shown (what Amazon checked)', r.rows[1].json.patches.length === 2 && r.rows[0].ok && r.rows[1].ok);
  const W2 = world({ amzError: ['CPC043-6R'] });
  const r2 = W2.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('CPC043-12R'), ROW('CPC043-6R'), ROW('CPC043-4R', { attributes: { country_of_origin: [E('Atlantis')] } })], apply: true });
  ok('apply:true but one row INVALID (Amazon\'s ERROR) and one with a schema problem: NOTHING sent — all or nothing', !r2.ok && r2.previewOnly && !W2.calls.some(c => c.p && /^\/listings\//.test(c.p) && !/VALIDATION_PREVIEW|summaries/.test(c.p)) && /2 of 3 rows would not be accepted — nothing was sent/.test(r2.error), r2.error);
  ok('…the row with a schema problem was not even checked with Amazon; the reasons per row', !W2.calls.some(c => c.p && /CPC043-4R.*VALIDATION_PREVIEW/.test(c.p)) && /Atlantis/.test(r2.rows[2].problems[0]) && r2.rows[1].issues[0].message === `'brand' is required but not supplied.`);
  const W3 = world({ exists: ['CPC043-6R'] });
  const r3 = W3.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('CPC043-6R')], apply: false });
  ok('a PUT on a SKU Amazon already has: refused ("already on Amazon — choose Partial update …")', !r3.ok && /already on Amazon — choose Partial update/.test(r3.rows[0].problems[0]));
  const W4 = world({ exists: ['CPC043-6R'] });
  const r4 = W4.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('CPC043-6R', { replace: true })], apply: false });
  ok('…unless the person chose Full Update for that row (replace)', r4.ok && !W4.calls.some(c => c.p && /summaries/.test(c.p)));
  const W5 = world();
  const r5 = W5.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('A', { attributes: { main_product_image_locator: [{ marketplace_id: MK, media_location: 'https://example.com/x.jpg' }] } })], apply: false });
  ok('pictures only as Amazon has them (m.media-amazon.com) — any other URL refused before anything', !r5.ok && /pictures are only sent back as Amazon has them/.test(r5.error) && !W5.calls.length);
  ok('shape checks: SKU, op, twice, too many', /not a SKU/.test(W5.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [{ sku: 'a b <c>', op: 'put', attributes: { item_name: [] } }] }).error)
    && /patch or put/.test(W5.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [{ sku: 'A', op: 'delete', attributes: { item_name: [] } }] }).error)
    && /twice/.test(W5.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('A'), ROW('A')] }).error)
    && /At most 150/.test(W5.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: Array.from({ length: 151 }, (x, i) => ROW('S' + i)) }).error));
}

console.log('== 3. sent: ≤ 20 one by one, > 20 one JSON_LISTINGS_FEED ==');
{
  const W = world();
  const r = W.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('CPC043-12R'), ROW('CPC043-6R', { op: 'patch' })], apply: true, by: 'vee@example.com' });
  const real = W.calls.filter(c => c.p && /^\/listings\//.test(c.p) && !/VALIDATION_PREVIEW|summaries/.test(c.p));
  ok('2 rows: checked first, then sent one by one — PUT the new one, PATCH the existing one; ACCEPTED, submission ids', r.ok && r.sent && r.way === 'items' && real.length === 2 && real[0].m === 'put' && real[1].m === 'patch' && r.rows[0].sent.submissionId === 'sub-CPC043-12R' && r.rows[1].sent.sentStatus === 'ACCEPTED');
  ok('…the send log has each row, by the person', W.logs.length === 2 && W.logs[0].by === 'vee@example.com' && W.logs[0].sku === 'CPC043-12R' && /^flat file put /.test(W.logs[0].paths[0]) && /^flat file patch /.test(W.logs[1].paths[0]));
  ok('…paced for Amazon (5 a second)', W.sleeps.length >= 4 && W.sleeps.every(x => x >= 200));
  const F = world();
  const rows = Array.from({ length: 25 }, (x, i) => ROW('CPC' + String(i).padStart(3, '0'), i % 2 ? { op: 'patch' } : {}));
  const rf = F.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows, apply: true });
  const pre = F.calls.filter(c => c.p && /VALIDATION_PREVIEW/.test(c.p)).length, one = F.calls.filter(c => c.p && /^\/listings\//.test(c.p) && !/VALIDATION_PREVIEW|summaries/.test(c.p)).length;
  ok('25 rows: all 25 checked first (VALIDATION_PREVIEW), none sent one by one — ONE JSON_LISTINGS_FEED, feedId 987654', rf.ok && rf.way === 'feed' && rf.feedId === '987654' && pre === 25 && one === 0, JSON.stringify(rf).slice(0, 300));
  const doc = F.calls.find(c => c.p === '/feeds/2021-06-30/documents'), cf = F.calls.find(c => c.p === '/feeds/2021-06-30/feeds');
  ok('the feed: a document (application/json), the JSON uploaded to its URL, createFeed JSON_LISTINGS_FEED for the US marketplace', doc.body.contentType === 'application/json; charset=UTF-8' && F.uploads.length === 1 && F.uploads[0].url === 'https://s3.test/upload/doc-1'
    && cf.body.feedType === 'JSON_LISTINGS_FEED' && cf.body.inputFeedDocumentId === 'doc-1' && cf.body.marketplaceIds[0] === MK);
  const feed = JSON.parse(F.uploads[0].opt.payload);
  ok('…its messages: header sellerId / version 2.0; UPDATE (new, requirements, attributes) and PATCH (patches) — the converted values', feed.header.sellerId === 'A1SELLER' && feed.header.version === '2.0' && feed.messages.length === 25
    && feed.messages[0].operationType === 'UPDATE' && feed.messages[0].requirements === 'LISTING' && feed.messages[0].attributes.batteries_required[0].value === false
    && feed.messages[1].operationType === 'PATCH' && feed.messages[1].patches[0].op === 'replace' && feed.messages[1].messageId === 2 && feed.messages[1].sku === 'CPC001');
  ok('…one log line for the feed', F.logs.length === 1 && /^JSON_LISTINGS_FEED 987654 \(25 rows/.test(F.logs[0].paths[0]));
}

console.log('== the feed\'s report ==');
{
  const W = world({ report: { summary: { errors: 1, warnings: 0, messagesProcessed: 25, messagesAccepted: 24, messagesInvalid: 1 }, issues: [{ messageId: 3, severity: 'ERROR', code: '4000001', message: 'The value for size is too long', attributeNames: ['size'] }] } });
  const s = W.lfeedStatus_({ brand: 'CPC', feedId: '987654' });
  ok('GET status: DONE, the summary and each issue by message id (the gzip report read)', s.ok && s.done && s.status === 'DONE' && s.summary.messagesAccepted === 24 && s.issues[0].messageId === 3 && s.issues[0].message === 'The value for size is too long');
  const P = world({ feedStatus: 'IN_PROGRESS' });
  const s2 = P.lfeedStatus_({ brand: 'CPC', feedId: '987654' });
  ok('…IN_PROGRESS: not done, no report read yet', s2.ok && !s2.done && s2.status === 'IN_PROGRESS' && !P.calls.some(c => /documents\/rep-1/.test(c.p || '')));
  ok('…a feed id that is not one: refused', /Give the feed id/.test(W.lfeedStatus_({ brand: 'CPC', feedId: '../x' }).error));
}

console.log('== only a signed-in person sends; the log names the person the backend confirmed ==');
{
  const W = world();
  const r = W.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('CPC043-12R')], apply: true, by: 'vee@example.com' }, { email: '', why: 'token expired' });
  ok('no confirmed person (doPost\'s writerOf_ gave none): "Sign in again — the backend could not confirm who you are (token expired)." — nothing read, checked or sent', !r.ok && r.error === 'Sign in again — the backend could not confirm who you are (token expired).' && !W.calls.length && !W.sheet.length);
  const r0 = W.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('CPC043-12R')], apply: true }, null);
  ok('…no `who` at all (a bare Code.gs line without it): refused the same way', !r0.ok && /^Sign in again — the backend could not confirm who you are \(no signed-in person\)\.$/.test(r0.error) && !W.calls.length);
  const M = world();
  M.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('CPC043-12R')], apply: true, by: 'someone-else@example.com' }, { email: 'vee@ridhihome.test' });
  ok('the browser\'s `by` is never trusted: the log and the send record carry the confirmed e-mail', M.sheet[1][1] === 'vee@ridhihome.test' && M.logs[0].by === 'vee@ridhihome.test');
  ok('Code.gs passes the confirmed person (writerOf_(p.idToken)) to lfeedSend_ — doPost\'s shared who, or the line\'s own check', SEND_OK);
}

console.log('== parents first; the 6-minute limit; the log ==');
{
  const W = world();
  const par = ROW('CPC-RT-P', { requirements: 'LISTING_PRODUCT_ONLY' });
  W.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('CPC043-12R'), par, ROW('CPC043-6R')], apply: true, by: 'vee@example.com' });
  const sent = W.calls.filter(c => c.p && /^\/listings\//.test(c.p) && !/VALIDATION_PREVIEW|summaries/.test(c.p)).map(c => decodeURIComponent(c.p.match(/A1SELLER\/([^?]+)/)[1]));
  ok('the parent row is sent FIRST (a child names a parent that must exist), the children in their order', sent.join() === 'CPC-RT-P,CPC043-12R,CPC043-6R', sent.join());
  ok('…the log: a "Sent" sheet made once (its id kept in LFEED_LOG_ID), headings, then one row: who, brand, product type, way, 3 rows, 0 Partial / 3 Full, ACCEPTED, each row', W.props.LFEED_LOG_ID === 'SHEET1' && W.sheet[0][0] === 'When' && W.sheet.length === 2 && W.sheet[1][1] === 'vee@example.com' && W.sheet[1][2] === 'CPC' && W.sheet[1][3] === 'TABLECLOTH' && W.sheet[1][4] === 'items' && W.sheet[1][5] === 3 && W.sheet[1][6] === 0 && W.sheet[1][8] === 'ACCEPTED (all 3)' && JSON.parse(W.sheet[1][11])[0].sku === 'CPC-RT-P', JSON.stringify(W.sheet[1]).slice(0, 300));
  const L = W.lfeedLogRead_({ brand: 'CPC' });
  ok('GET lfeed=log → the rows, newest first, with each row\'s result', L.ok && L.rows.length === 1 && L.rows[0].n === 3 && L.rows[0].result === 'ACCEPTED (all 3)' && L.rows[0].each.length === 3 && L.rows[0].each[0].status === 'ACCEPTED');
  const T = world({ slow: 100000 });
  const r = T.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('A1'), ROW('A2'), ROW('A3'), ROW('A4'), ROW('A5')], apply: false });
  ok('a check reaching ~4.5 minutes stops safely: { resume: n } with the rows checked so far — nothing sent', r.ok && r.previewOnly && r.resume === 3 && r.rows.length === 3 && !T.calls.some(c => c.p && /^\/listings\//.test(c.p) && !/VALIDATION_PREVIEW|summaries/.test(c.p)), JSON.stringify({ resume: r.resume, n: (r.rows || []).length }));
  const r2 = T.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('A1'), ROW('A2'), ROW('A3'), ROW('A4'), ROW('A5')], apply: false, from: 3 });
  ok('…asked again from row 3: rows 4 and 5 checked', r2.ok && !r2.resume && r2.rows.length === 2 && r2.rows[0].sku === 'A4');
  const r3 = T.lfeedSend_({ brand: 'CPC', productType: 'TABLECLOTH', rows: [ROW('A1'), ROW('A2'), ROW('A3'), ROW('A4'), ROW('A5')], apply: true });
  ok('a SEND that runs out of time while checking: nothing sent — "Amazon took too long to check every row — nothing was sent"', !r3.ok && r3.timeUp && /nothing was sent/.test(r3.error) && !T.calls.some(c => c.p && /^\/listings\//.test(c.p) && !/VALIDATION_PREVIEW|summaries/.test(c.p)));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
