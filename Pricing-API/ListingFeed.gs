/* Pricing-API / ListingFeed.gs — Create Listing "Send to Amazon" (1 Dec 2026): the flat-file rows sent as JSON, never as a spreadsheet.
 *
 * A NEW FILE THAT CHANGES NOTHING ELSE. Three single lines in Code.gs:
 *     doPost, beside the lcreate=put line:   if (p.lfeed === 'send') return json_(lfeedSend_(p, who));
 *     doGet,  beside the lfix=comp line:     if (p.lfeed === 'status') return json_(lfeedStatus_(p));
 *     doGet,  under it:                      if (p.lfeed === 'log') return json_(lfeedLogRead_(p));
 *
 *   SIGNED IN, ALWAYS: it sends to Amazon, so it runs only for a person the backend itself confirmed — `who` is doPost's writerOf_(p.idToken)
 *   (the person's Firebase ID token, checked with Google, rights on record), passed as the second argument. No confirmed person → "Sign in
 *   again — the backend could not confirm who you are (…)" and nothing is checked or sent, even before REQUIRE_SIGNIN is switched on.
 *   The person in the log is that confirmed e-mail — never the `by` the browser sent.
 *   POST {lfeed:'send', brand, productType, rows: [{ sku, op: 'patch' | 'put', requirements, replace, attributes: { name: [ {…} ] } }],
 *         apply, by}
 *     1 EVERY VALUE IS CONVERTED WITH AMAZON'S PRODUCT TYPE DEFINITIONS SCHEMA (the same schema read as ?lfix=schema): the words the
 *       template shows become the values Amazon takes — an allowed value by its name ("Not Applicable" → not_applicable, "India" → IN),
 *       Yes / No → true / false where the schema wants a yes/no, numbers as numbers. A value the schema does not allow, or an attribute this
 *       product type does not have, stops THAT row: it is never sent (Amazon is never given the label text).
 *     2 ALWAYS AMAZON'S CHECK FIRST: every row through the Listings Items API with mode=VALIDATION_PREVIEW (nothing changes on Amazon).
 *     3 SENT only when apply is true AND no row has a problem or an ERROR (or status INVALID) — all or nothing:
 *         ≤ 20 rows → the Listings Items API, one row at a time: "patch" (a listing Amazon has, Partial Update — only the attributes sent
 *                     change: one "replace" per attribute) or "put" (a new listing, or a Full Update the person chose: replace = true);
 *         > 20 rows → ONE JSON_LISTINGS_FEED (Feeds API: feed document → upload → createFeed), its feedId back.
 *       A "put" on a SKU Amazon already has is refused unless that row is a Full Update the person chose (replace).
 *       Pictures only as Amazon has them (https://m.media-amazon.com/…) — this file never sends a new picture.
 *   GET ?lfeed=status&brand=&feedId= → { ok, status, done, summary, issues: [{ messageId, severity, code, message, attrs }] } — the feed's
 *       processing report once Amazon is done.
 *   PARENT ROWS FIRST, then the children (a child names a parent that must exist).
 *   THE 6-MINUTE LIMIT: a check stops safely at ~4.5 minutes and answers { resume: n } — Sellora asks again from row n (nothing was sent);
 *   a send checks every row again first and sends nothing if the time runs out.
 *   THE LOG: every check-and-send, every feed report — a row in the "Sent" sheet of the spreadsheet in Script Property LFEED_LOG_ID (made
 *   by this file the first time, its id kept there): when, who, brand, product type, way, rows, Partial / Full, result, feed id, each row.
 *   GET ?lfeed=log&brand= → the last 100 (Sellora's "Sent listings").
 * Read only from the other files: limgSp_ / limgErr_ / limgSeller_ (ListingImages.gs), lfixSchemaDoc_ / lfixIssue_ / lfixLog_ (ListingFix.gs).
 * Main functions: lfeedSend_, lfeedStatus_, lfeedConvert_. */

var LFEED_MAX = 150;                       // rows in one send (a check takes ~1 s a row: an Apps Script run has 6 minutes)
var LFEED_TIME_MS = 270000;                // stop checking at 4.5 minutes (6 is the limit): resume from there
var LFEED_LOG_COLS = ['When', 'Who', 'Brand', 'Product type', 'Way', 'Rows', 'Partial', 'Full or new', 'Result', 'Feed id', 'SKUs', 'Each row'];
var LFEED_ITEMS_MAX = 20;                  // up to this many: one by one; more: one JSON_LISTINGS_FEED
var LFEED_ATTR = /^[a-z0-9_]{1,80}$/;
var LFEED_SKU = /^[A-Za-z0-9._\-\/ ]{1,40}$/;
var LFEED_IMG = /image_locator/;
var LFEED_AMZ_IMG = /^https:\/\/m\.media-amazon\.com\/images\//;
var LFEED_KEEP = { marketplace_id: 1, language_tag: 1, audience: 1 };

/* ---- 1. the values, converted with the schema ---- */
/** attrs { name: [entry…] } → { attributes, problems: [text] } with every leaf as Amazon's schema takes it. */
function lfeedConvert_(props, attrs, mk) {
  var out = {}, problems = [];
  Object.keys(attrs || {}).forEach(function (name) {
    var def = props[name];
    if (!def) { problems.push(name + ': not an attribute of this product type'); return; }
    var item = def.items || {};
    out[name] = (attrs[name] || []).map(function (e, i) {
      var v = lfeedValue_(item, e, name + (attrs[name].length > 1 ? ' #' + (i + 1) : ''), problems);
      if (v && typeof v === 'object' && !Array.isArray(v) && item.properties && item.properties.marketplace_id && !v.marketplace_id) v.marketplace_id = mk;
      return v;
    });
  });
  return { attributes: out, problems: problems };
}
function lfeedValue_(def, v, at, problems) {
  if (v == null || v === '') return v;
  if (Array.isArray(v)) return v.map(function (x) { return lfeedValue_(def.items || def, x, at, problems); });
  if (typeof v === 'object') {
    var props = def.properties || (def.items && def.items.properties) || {}, o = {};
    Object.keys(v).forEach(function (k) {
      if (LFEED_KEEP[k] && !(props[k] && (props[k].enum || props[k].type === 'boolean'))) { o[k] = v[k]; return; }
      if (!props[k]) { problems.push(at + '.' + k + ': not a field Amazon has here'); return; }
      o[k] = lfeedValue_(props[k], v[k], at + '.' + k, problems);
    });
    return o;
  }
  return lfeedLeaf_(def, v, at, problems);
}
function lfeedLeaf_(def, v, at, problems) {
  var enums = [], names = [], free = false;
  [def].concat(def.anyOf || [], def.oneOf || []).forEach(function (d) {
    if (!d) return;
    if (d.enum) { enums = enums.concat(d.enum); names = names.concat(d.enumNames || d.enum); }
    else if (d !== def && (d.type === 'string' || d.type === 'number' || d.type === 'integer')) free = true;
  });
  var type = def.type || ((def.anyOf || []).filter(function (d) { return d.type; })[0] || {}).type;
  var s = String(v).trim();
  if (enums.length) {
    var low = s.toLowerCase();
    for (var j = 0; j < enums.length; j++) if (String(enums[j]).toLowerCase() === low || String(names[j] || '').toLowerCase() === low) return enums[j];
    // the template's path-style words "Home & Kitchen > … > Tablecloths (tablecloths)": the value in brackets, when it is one Amazon allows
    var code = (s.match(/\(([^()]+)\)\s*$/) || [])[1];
    if (code) for (var q = 0; q < enums.length; q++) if (String(enums[q]).toLowerCase() === code.trim().toLowerCase()) return enums[q];
    if (free) return lfeedNum_(type, s, at, problems);
    problems.push(at + ': "' + s + '" is not a value Amazon allows' + (names.length <= 12 ? ' (' + names.join(', ') + ')' : ''));
    return s;
  }
  if (type === 'boolean') {
    if (typeof v === 'boolean') return v;
    if (/^(yes|true|y|1)$/i.test(s)) return true;
    if (/^(no|false|n|0)$/i.test(s)) return false;
    problems.push(at + ': "' + s + '" is not Yes or No');
    return s;
  }
  return lfeedNum_(type, s, at, problems);
}
function lfeedNum_(type, s, at, problems) {
  if (type !== 'number' && type !== 'integer') return s;
  var n = Number(String(s).replace(/,/g, ''));
  if (s === '' || !isFinite(n)) { problems.push(at + ': "' + s + '" is not a number'); return s; }
  return type === 'integer' ? Math.round(n) : n;
}

/* ---- 2 + 3. check, then send ---- */
function lfeedPath_(seller, sku, mk) {
  return '/listings/2021-08-01/items/' + seller + '/' + encodeURIComponent(sku) + '?marketplaceIds=' + mk + '&includedData=issues';
}
function lfeedSend_(p, who) {
  if (!who || !who.email) return { ok: false, error: 'Sign in again — the backend could not confirm who you are (' + ((who && who.why) || 'no signed-in person') + ').' };
  p.by = who.email;                                          // the confirmed person, not what the browser said
  setBrand_(p.brand);
  var pt = String(p.productType || '').trim().toUpperCase();
  var rows = Array.isArray(p.rows) ? p.rows : [];
  if (!/^[A-Z0-9_]{2,60}$/.test(pt)) return { ok: false, error: 'Give the product type.' };
  if (!rows.length) return { ok: false, error: 'No rows to send.' };
  if (rows.length > LFEED_MAX) return { ok: false, error: 'At most ' + LFEED_MAX + ' rows at once.' };
  var seen = {};
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i] || {}, sku = String(r.sku || '').trim();
    if (!LFEED_SKU.test(sku)) return { ok: false, error: 'Row ' + (i + 1) + ': not a SKU this screen may send.' };
    if (seen[sku]) return { ok: false, error: 'SKU ' + sku + ' is in the rows twice.' };
    seen[sku] = 1;
    if (r.op !== 'patch' && r.op !== 'put') return { ok: false, error: sku + ': the action must be patch or put.' };
    var names = Object.keys(r.attributes || {});
    if (!names.length) return { ok: false, error: sku + ': nothing to send.' };
    var bad = names.filter(function (k) { return !LFEED_ATTR.test(k) || !Array.isArray(r.attributes[k]); });
    if (bad.length) return { ok: false, error: sku + ': not an attribute this screen may send: ' + bad[0] };
    var img = names.filter(function (k) {
      if (!LFEED_IMG.test(k)) return false;
      var urls = (JSON.stringify(r.attributes[k]).match(/"media_location":"[^"]*"/g) || []).map(function (m) { return m.replace(/^"media_location":"|"$/g, ''); });
      return !urls.length || urls.some(function (u) { return !LFEED_AMZ_IMG.test(u); });
    });
    if (img.length) return { ok: false, error: sku + ': pictures are only sent back as Amazon has them (' + img[0] + ').' };
  }
  var doc;
  try { doc = lfixSchemaDoc_(pt); } catch (e) { return { ok: false, error: String(e.message || e) }; }
  var props = (doc.schema && doc.schema.properties) || {};
  var mk = marketplaceId_(), seller;
  try { seller = limgSeller_(''); } catch (e) { return { ok: false, error: String(e.message || e) }; }

  // the parents first (a child names a parent that must exist), the rest in their order
  rows = rows.map(function (r, k) { return { r: r, k: k }; }).sort(function (a, b) { return (a.r.requirements === 'LISTING_PRODUCT_ONLY' ? 0 : 1) - (b.r.requirements === 'LISTING_PRODUCT_ONLY' ? 0 : 1) || a.k - b.k; }).map(function (x) { return x.r; });
  var items = rows.map(function (r) {
    var c = lfeedConvert_(props, r.attributes, mk), sku = String(r.sku).trim();
    var body = r.op === 'patch'
      ? { productType: pt, patches: Object.keys(c.attributes).map(function (k) { return { op: 'replace', path: '/attributes/' + k, value: c.attributes[k] }; }) }
      : { productType: pt, requirements: r.requirements === 'LISTING_PRODUCT_ONLY' ? 'LISTING_PRODUCT_ONLY' : 'LISTING', attributes: c.attributes };
    return { sku: sku, op: r.op, replace: !!r.replace, body: body, problems: c.problems, issues: [], status: '', error: '' };
  });
  // a new listing must be new: a "put" over a SKU Amazon has only when the person chose Full Update for that row
  items.forEach(function (it) {
    if (it.problems.length || it.op !== 'put' || it.replace) return;
    var have = limgSp_('/listings/2021-08-01/items/' + seller + '/' + encodeURIComponent(it.sku) + '?marketplaceIds=' + mk + '&includedData=summaries', 'get');
    if (have.code === 200 && have.body && have.body.sku) it.problems.push('already on Amazon — choose Partial update (or Full update on purpose) for this row');
    else if (have.code >= 300 && have.code !== 404) it.error = limgErr_(have, 'Checking ' + it.sku + ' is new').error;
  });
  // Amazon's check, every row the schema accepted (nothing changes) — from row p.from on (a check resumed), within the time limit
  var t0 = Date.now(), from = Math.max(0, Math.min(items.length, Number(p.from) || 0)), stopAt = -1;
  if (p.apply) from = 0;
  items.forEach(function (it, k) {
    if (k < from || stopAt >= 0) return;
    if (Date.now() - t0 > LFEED_TIME_MS) { stopAt = k; return; }
    if (it.problems.length || it.error) return;
    var r = limgSp_(lfeedPath_(seller, it.sku, mk) + '&mode=VALIDATION_PREVIEW', it.op, it.body);
    if (r.code >= 300) { it.error = limgErr_(r, 'Checking ' + it.sku + ' with Amazon').error; return; }
    it.status = r.body.status || '';
    it.issues = (r.body.issues || []).map(lfixIssue_);
    Utilities.sleep(220);                // the Listings Items API: 5 a second
  });
  if (stopAt >= 0) {
    if (p.apply) return { ok: false, timeUp: true, way: items.length > LFEED_ITEMS_MAX ? 'feed' : 'items', productType: pt, error: 'Amazon took too long to check every row — nothing was sent. Send fewer rows at once.' };
    return { ok: true, previewOnly: true, resume: stopAt, way: items.length > LFEED_ITEMS_MAX ? 'feed' : 'items', productType: pt,
      rows: items.slice(from, stopAt).map(function (it) { return { sku: it.sku, op: it.op, ok: !(it.problems.length || it.error || it.status === 'INVALID' || it.issues.some(function (x) { return x.severity === 'ERROR'; })), status: it.status, problems: it.problems, issues: it.issues, error: it.error, json: it.body }; }) };
  }
  var isBad = function (it) { return it.problems.length || it.error || it.status === 'INVALID' || it.issues.some(function (x) { return x.severity === 'ERROR'; }); };
  var bad = items.filter(isBad);
  var way = items.length > LFEED_ITEMS_MAX ? 'feed' : 'items';
  var report = function (extra) {
    return items.map(function (it, k) { return Object.assign({ sku: it.sku, op: it.op, ok: !isBad(it), status: it.status, problems: it.problems, issues: it.issues, error: it.error, json: it.body }, extra ? extra(it, k) : {}); });
  };
  if (bad.length || !p.apply) {
    if (p.apply) lfeedLog_(p, pt, way, items, 'NOT SENT — ' + bad.length + ' row(s) would not be accepted', '');
    return { ok: !bad.length, previewOnly: true, way: way, productType: pt, rows: from ? report().slice(from) : report(),
      error: bad.length ? bad.length + ' of ' + items.length + ' row' + (items.length === 1 ? '' : 's') + ' would not be accepted — nothing was sent.' : '' };
  }
  // sent
  if (way === 'items') {
    var sent = items.map(function (it) {
      var r = limgSp_(lfeedPath_(seller, it.sku, mk), it.op, it.body);
      Utilities.sleep(220);
      if (r.code >= 300) return { ok: false, error: limgErr_(r, 'Sending ' + it.sku).error };
      return { ok: r.body.status === 'ACCEPTED', sentStatus: r.body.status, submissionId: r.body.submissionId || '', sentIssues: (r.body.issues || []).map(lfixIssue_) };
    });
    items.forEach(function (it, k) {
      lfixLog_({ at: new Date().toISOString(), by: String(p.by || ''), brand: ACTIVE_PREFIX, sku: it.sku,
        paths: [(it.op === 'patch' ? 'flat file patch ' : 'flat file put ') + Object.keys(it.body.attributes || {}).concat((it.body.patches || []).map(function (x) { return x.path.replace('/attributes/', ''); })).length + ' attributes'],
        status: sent[k].sentStatus || 'ERROR', submissionId: sent[k].submissionId || '' });
    });
    var okAll = sent.every(function (x) { return x.ok; });
    lfeedLog_(p, pt, way, items, okAll ? 'ACCEPTED (all ' + items.length + ')' : sent.filter(function (x) { return x.ok; }).length + ' of ' + items.length + ' accepted', '', sent);
    return { ok: okAll, sent: true, way: way, productType: pt, rows: report(function (it, k) { return { sent: sent[k] }; }),
      error: okAll ? '' : sent.filter(function (x) { return !x.ok; }).length + ' row(s) not accepted — see each row.' };
  }
  var feed = { header: { sellerId: seller, version: '2.0', issueLocale: 'en_US' }, messages: items.map(function (it, k) {
    var m = { messageId: k + 1, sku: it.sku, operationType: it.op === 'patch' ? 'PATCH' : 'UPDATE', productType: pt };
    if (it.op === 'patch') m.patches = it.body.patches; else { m.requirements = it.body.requirements; m.attributes = it.body.attributes; }
    return m;
  }) };
  var d = limgSp_('/feeds/2021-06-30/documents', 'post', { contentType: 'application/json; charset=UTF-8' });
  if (d.code >= 300) return limgErr_(d, 'Creating the feed document');
  var up = UrlFetchApp.fetch(d.body.url, { method: 'put', contentType: 'application/json; charset=UTF-8', payload: JSON.stringify(feed), muteHttpExceptions: true });
  if (up.getResponseCode() >= 300) return { ok: false, error: 'Uploading the feed to Amazon failed (' + up.getResponseCode() + ') — nothing was sent.' };
  var f = limgSp_('/feeds/2021-06-30/feeds', 'post', { feedType: 'JSON_LISTINGS_FEED', marketplaceIds: [mk], inputFeedDocumentId: d.body.feedDocumentId });
  if (f.code >= 300) return limgErr_(f, 'Submitting the feed');
  lfixLog_({ at: new Date().toISOString(), by: String(p.by || ''), brand: ACTIVE_PREFIX, sku: items[0].sku,
    paths: ['JSON_LISTINGS_FEED ' + f.body.feedId + ' (' + items.length + ' rows: ' + items.map(function (it) { return it.sku; }).slice(0, 30).join(', ') + ')'], status: 'SUBMITTED', submissionId: f.body.feedId });
  lfeedLog_(p, pt, way, items, 'FEED SUBMITTED — Amazon is processing it', f.body.feedId);
  return { ok: true, sent: true, way: way, productType: pt, feedId: f.body.feedId, rows: report(function (it, k) { return { messageId: k + 1 }; }) };
}

/* ---- the feed's processing report ---- */
function lfeedStatus_(p) {
  setBrand_(p.brand);
  var id = String(p.feedId || '').trim();
  if (!/^[0-9]{1,30}$/.test(id)) return { ok: false, error: 'Give the feed id.' };
  var f = limgSp_('/feeds/2021-06-30/feeds/' + id, 'get');
  if (f.code >= 300) return limgErr_(f, 'Reading the feed');
  var st = f.body.processingStatus || '';
  var out = { ok: true, feedId: id, status: st, done: st === 'DONE' || st === 'FATAL' || st === 'CANCELLED' };
  if (!out.done || !f.body.resultFeedDocumentId) return out;
  var d = limgSp_('/feeds/2021-06-30/documents/' + encodeURIComponent(f.body.resultFeedDocumentId), 'get');
  if (d.code >= 300) return Object.assign(out, { report: false, error: limgErr_(d, 'Reading the feed report').error });
  var resp = UrlFetchApp.fetch(d.body.url, { muteHttpExceptions: true });
  var text = d.body.compressionAlgorithm === 'GZIP' ? Utilities.ungzip(resp.getBlob().setContentType('application/x-gzip')).getDataAsString() : resp.getContentText();
  var rep;
  try { rep = JSON.parse(text); } catch (e) { return Object.assign(out, { report: false, error: 'Amazon\'s report is not JSON: ' + String(text).slice(0, 200) }); }
  out.summary = rep.summary || {};
  out.issues = (rep.issues || []).slice(0, 500).map(function (x) { return { messageId: x.messageId, severity: x.severity, code: x.code, message: x.message, attrs: x.attributeNames || [] }; });
  if (p.log !== false) lfeedLogRow_([new Date().toISOString(), String(p.by || ''), ACTIVE_PREFIX, '', 'feed report', '', '', '', st + ' — ' + JSON.stringify(out.summary).slice(0, 300), id, '', JSON.stringify(out.issues.slice(0, 60)).slice(0, 45000)]);
  return out;
}

/* ---- the log: one row per check-and-send, per feed report ("Sent" sheet of LFEED_LOG_ID) ---- */
function lfeedLogSheet_(make) {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('LFEED_LOG_ID'), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    if (!make) return null;
    ss = SpreadsheetApp.create('Sellora — listings sent to Amazon (ListingFeed)');
    props.setProperty('LFEED_LOG_ID', ss.getId());
  }
  var sh = ss.getSheetByName('Sent');
  if (!sh) { if (!make) return null; sh = ss.insertSheet('Sent'); sh.appendRow(LFEED_LOG_COLS); sh.setFrozenRows(1); }
  return sh;
}
function lfeedLogRow_(row) {
  try { lfeedLogSheet_(true).appendRow(row); } catch (e) { console.log('ListingFeed log: ' + (e.message || e)); }   // the send is never undone by its log
}
function lfeedLog_(p, pt, way, items, result, feedId, sent) {
  var partial = items.filter(function (it) { return it.op === 'patch'; }).length;
  lfeedLogRow_([new Date().toISOString(), String(p.by || ''), ACTIVE_PREFIX, pt, way, items.length, partial, items.length - partial, result, feedId || '',
    items.map(function (it) { return it.sku; }).join(', ').slice(0, 5000),
    JSON.stringify(items.map(function (it, k) { var x = sent && sent[k]; return { sku: it.sku, op: it.op, ok: x ? !!x.ok : null, status: x ? (x.sentStatus || 'ERROR') : '', id: x ? x.submissionId || '' : '', msg: x && !x.ok ? String(x.error || ((x.sentIssues || [])[0] || {}).message || '').slice(0, 200) : '' }; })).slice(0, 45000)]);
}
/** GET ?lfeed=log&brand= → { ok, rows: [{ at, by, brand, pt, way, n, partial, full, result, feedId, skus, each }] } — the last 100, newest first. */
function lfeedLogRead_(p) {
  var sh = lfeedLogSheet_(false);
  if (!sh) return { ok: true, rows: [] };
  var last = sh.getLastRow();
  if (last < 2) return { ok: true, rows: [] };
  var n = Math.min(100, last - 1), vals = sh.getRange(last - n + 1, 1, n, LFEED_LOG_COLS.length).getValues();
  var brand = String(p.brand || '').toUpperCase();
  var rows = vals.map(function (v) { var each = []; try { each = JSON.parse(v[11] || '[]'); } catch (e) { each = []; }
    return { at: String(v[0]), by: String(v[1]), brand: String(v[2]), pt: String(v[3]), way: String(v[4]), n: Number(v[5]) || 0, partial: Number(v[6]) || 0, full: Number(v[7]) || 0, result: String(v[8]), feedId: String(v[9]), skus: String(v[10]), each: each }; })
    .filter(function (r) { return !brand || r.brand === brand; }).reverse();
  return { ok: true, rows: rows };
}
