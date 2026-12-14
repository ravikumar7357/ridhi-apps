/* Listing content (src/app/listing/listing-content.js) with the real Listing Rules (listing-rules.js) behind it.
 *   node tests/listing-content-test.js */
const fs = require('fs'), path = require('path');
const L = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'listing', f), 'utf8');
// (#10) Apply all goes through the one send path, the Amazon check popup (listing-send-check.js)
const SRC = L('listing-rules.js') + '\n' + L('listing-content.js') + '\n' + L('listing-send-check.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };

function load(opts) {
  opts = opts || {};
  const els = {};
  const el = id => els[id] || (els[id] = { id, value: id === 'leBrand' ? 'SP' : '', innerHTML: '', textContent: '', disabled: false, files: [] });
  const calls = [];
  const ctx = {
    $: el, document: { querySelectorAll: () => [], createElement: () => ({ click() {} }) }, URL: { createObjectURL: () => 'blob:', revokeObjectURL() {} }, Blob: class { constructor(p) { this.p = p; } },
    BRAND_NAME: { SP: 'Ridhi', CPC: 'Cotton Print Club' }, getDoc: async () => ({ exists: () => false }), setDoc: async () => {}, doc: () => ({}), db: {}, serverTimestamp: () => 0,
    baCall: async p => { calls.push(p); if (p.lfix === 'content') return { ok: true, items: Object.fromEntries(p.skus.split(',').filter(s => opts.content && opts.content[s]).map(s => [s, opts.content[s]])) }; if (p.sales === 'cat') return { map: opts.cat || {} }; return {}; },
    imPost: async b => { calls.push(b); return opts.post ? opts.post(b) : { ok: true, previewOnly: !b.apply, status: 'VALID', submissionId: 'sub123456789' }; },
    ME: { email: 't' }, LE: null, LE_EDIT: {}, leEsc: s => String(s == null ? '' : s), leMsg: () => {}, leRows: () => opts.rows || [], confirm: () => true, setTimeout,
    TextEncoder, TextDecoder, DecompressionStream, Response, Uint8Array, DataView,
  };
  const api = new Function(...Object.keys(ctx), SRC + '\n;LR = JSON.parse(JSON.stringify(LR_DEFAULT)); LR_CAT.SP = ' + JSON.stringify(opts.cat || {}) + '; LR_CAT.CPC = {};'
    + '\n;return { lcCheck, lcTemplateTitle, lcSuggestKeywords, lcColumns, lcXlsx, lcReadXlsx, lcCsv, lcBytes, lcUpload, lcUpSend, getUp: () => LC_UP, LR_DEFAULT, SQ, sqApprove, sqClose };')(...Object.values(ctx));
  return Object.assign(api, { els, el, calls });
}
const has = (list, re) => list.some(f => re.test(f.msg));

(async () => {
  const cat = { 'RTC1-6090': { color: 'Indigo Blue', size: '60x90', subcat: 'Rectangle Tablecloth' }, 'RCN1': { color: 'Sage', size: '20x20', subcat: 'Napkin Set' } };
  const A = load({ cat });

  console.log('== the rules on each field ==');
  ok('a 210-character title is refused', A.lcCheck('item_name', ['x'.repeat(210)]).some(f => f.bad && /200/.test(f.msg)));
  ok('a 120-character title is flagged for the 75 rule, not refused', (r => !r.some(f => f.bad) && has(r, /75 or less/))(A.lcCheck('item_name', ['Ridhi Block Print '.repeat(7)])));
  // (2 Dec 2026) a size is accepted as written — "60x90 Inches", "90x60", no unit: never a size line; only a title with NO size says "Size missing"
  ok('a size written another way is NOT flagged ("60x90 Inches")', !A.lcCheck('item_name', ['Ridhi Tablecloth 60x90 Inches Block Print']).some(x => /Size/.test(x.msg)), JSON.stringify(A.lcCheck('item_name', ['Ridhi Tablecloth 60x90 Inches Block Print'])));
  ok('…nor a size with no unit, nor written the other way round ("60x90", "90x60")', ['60x90', '90x60'].every(z => !A.lcCheck('item_name', ['Ridhi Indigo Blue Hand Block Print Rectangle Tablecloth ' + z], { brand: 'SP', sku: 'RTC1-6090' }).some(x => /Size|Inch/.test(x.msg))),
    JSON.stringify(A.lcCheck('item_name', ['Ridhi Indigo Blue Hand Block Print Rectangle Tablecloth 60x90'], { brand: 'SP', sku: 'RTC1-6090' })));
  ok('…a title with NO size at all: "Size missing"', A.lcCheck('item_name', ['Ridhi Indigo Blue Hand Block Print Rectangle Tablecloth'], { brand: 'SP', sku: 'RTC1-6090' }).some(x => /Size missing/.test(x.msg)),
    JSON.stringify(A.lcCheck('item_name', ['Ridhi Indigo Blue Hand Block Print Rectangle Tablecloth'], { brand: 'SP', sku: 'RTC1-6090' })));
  ok('…our format itself is not flagged ("54x54 Inch" / "60 x 90 Inch")', !A.lcCheck('item_name', ['Ridhi Indigo Blue Hand Block Print Rectangle Tablecloth 60x90 Inch'], { brand: 'SP', sku: 'RTC1-6090' }).some(x => /Size|Missing|Spelling/.test(x.msg)));
  ok('a title missing the required words is flagged', has(A.lcCheck('item_name', ['Ridhi Cotton Tablecloth']), /needs one of "Block Print"/));
  const easterOut = A.lcCheck('item_name', ['Ridhi Block Print Napkins for Easter']);
  ok('an occasion out of season is flagged (Easter, in October)', has(easterOut, /Easter, which is out of season/), JSON.stringify(easterOut));
  ok('three bullets: the rules want five', has(A.lcCheck('bullet_point', ['a', 'b', 'c']), /3 bullet\(s\) — Listing Rules want 5/));
  ok('a 600-character bullet is refused', A.lcCheck('bullet_point', ['x'.repeat(600)]).some(f => f.bad));
  ok('a bullet repeated is flagged', has(A.lcCheck('bullet_point', ['Soft cotton', 'soft cotton ']), /repeats bullet 1/));
  ok('a short description is flagged', has(A.lcCheck('product_description', ['Nice']), /at least 200/));
  ok('search terms over 249 bytes of words are refused', A.lcCheck('generic_keyword', ['words '.repeat(50)]).some(f => f.bad && /250 bytes of words — over 249/.test(f.msg)), JSON.stringify(A.lcCheck('generic_keyword', ['words '.repeat(50)])));
  ok('spaces and ; , . do not count: 60 × "word " = 240 bytes of words, so not refused (300 raw bytes)', !A.lcCheck('generic_keyword', ['word '.repeat(60)]).some(f => f.bad) && A.lcBytes('word '.repeat(60)) === 300);
  ok('bytes, not characters: é is two', A.lcBytes('é') === 2);
  ok('search words already in the title are named as wasted', has(A.lcCheck('generic_keyword', ['tablecloth linen'], { title: 'Ridhi Tablecloth' }), /tablecloth/));

  console.log('== suggestions come only from Listing Rules ==');
  const full = A.lcTemplateTitle('SP', 'RTC1-6090', 200), short = A.lcTemplateTitle('SP', 'RTC1-6090', 75);
  // the default template is now OUR TITLE FORMAT: Brand · Colour · Hand Block Print · Shape · Product · Size · Inch
  ok('the template title for a tablecloth — in our title format, the catalogue\'s size exactly as written ("60x90" + Inch)', full === 'Ridhi Indigo Blue Hand Block Print Rectangle Tablecloth 60x90 Inch', full);
  // 19 Nov 2026 (the one suggestion-words rule): the uses go; brand, product, its real shape, material, size, "Hand Block Print" and the
  // colour all stay — 82 with only those, so the house rule's short forms of a 74–75 title: 60x90", no " - " → 74
  ok('the 75 version: already within 75, so the same title, every important word whole ("Hand Block Print", Rectangle, the colour, Inch)', short === full && short.length <= 75, short + ' (' + short.length + ')');
  ok('no template for a SKU the catalogue does not hold', A.lcTemplateTitle('SP', 'UNKNOWN', 200) === '');
  const kw = A.lcSuggestKeywords('SP', 'RTC1-6090', short, 'washable');
  ok('search terms: template words the title lacks, never past 249 bytes', /dining/.test(kw) && A.lcBytes(kw) <= 249 && /washable/.test(kw), kw);
  ok('…and its important words even though the title has them: hand, block print, tablecloth, its real shape (rectangle), cotton', ['hand', 'block', 'print', 'tablecloth', 'rectangle', 'cotton'].every(w => new RegExp('\\b' + w + '\\b').test(kw)), kw);
  const kwSq = A.lcSuggestKeywords('SP', 'RTC1-6090', short, 'washable square table');
  ok('…a shape that is not its shape is never added from the template; one the person wrote stays unless it must go to fit', !/\bsquare\b/.test(A.lcSuggestKeywords('SP', 'RTC1-6090', short, '')) && /\bsquare\b/.test(kwSq), kwSq);

  console.log('== Excel: out and back in ==');
  const head = ['SKU', 'ASIN', 'Title', 'Suggested title (Listing Rules)', 'Bullet 1', 'Bullet 2', 'Description', 'Search terms'];
  const bytes = A.lcXlsx([head, ['RTC1-6090', 'B01', 'New title', 'ignored', 'B one', '', 'A <good> & "fine" description', 'kw1 kw2'], ['RCN1', 'B02', '', '', '', '', '', '']]);
  const back = await A.lcReadXlsx(bytes);
  ok('what is written reads back exactly (escaping included)', back[1][0] === 'RTC1-6090' && back[1][6] === 'A <good> & "fine" description' && back[0][7] === 'Search terms', JSON.stringify(back[1]));
  const c = A.lcColumns(back);
  ok('columns are found by name, suggestions are not read', c.sku === 0 && c.title === 2 && c.desc === 6 && c.kw === 7 && c.bullets.join() === '4,5');
  ok('CSV works too, quotes and commas included', A.lcCsv('SKU,Title\n"X1","A, ""quoted"" title"\n')[1][1] === 'A, "quoted" title');

  console.log('== upload: compared with Amazon now, then sent row by row ==');
  const content = {
    'RTC1-6090': { productType: 'TABLECLOTH', item_name: [{ value: 'Old title', language_tag: 'en_US' }], bullet_point: [{ value: 'B one', language_tag: 'en_US' }],
      product_description: [{ value: 'x'.repeat(300), language_tag: 'en_US' }], generic_keyword: [] },
    'RCN1': { productType: 'CLOTH_NAPKIN', item_name: [{ value: 'Same', language_tag: 'en_US' }], bullet_point: [], product_description: [], generic_keyword: [] },
  };
  const U = load({ cat, content });
  const file = { name: 'c.xlsx', arrayBuffer: async () => U.lcXlsx([head,
    ['RTC1-6090', 'B01', 'Ridhi Tablecloth Rectangle 100% Cotton 60 x 90 Inch Block Print - Indigo Blue', 'x', 'B one', '', '', 'dining kitchen'],
    ['RCN1', 'B02', 'Same', '', '', '', '', ''], ['NOPE', '', 'T', '', '', '', '', '']]).buffer };
  await U.lcUpload(file);
  const up = U.getUp();
  const r1 = up.rows.find(r => r.sku === 'RTC1-6090');
  ok('only what changed becomes a patch (title + search terms; bullet and empty description left alone)',
    r1.patches.map(p => p.path).sort().join() === '/attributes/generic_keyword,/attributes/item_name', JSON.stringify(r1.patches.map(p => p.path)));
  ok('…carrying the language Amazon sent', r1.patches.every(p => p.value.every(v => v.language_tag === 'en_US')));
  ok('…and the product type for the patch', r1.productType === 'TABLECLOTH');
  ok('an unchanged row sends nothing', up.rows.find(r => r.sku === 'RCN1').state === 'same');
  ok('a SKU Amazon does not know is named, not sent', up.rows.find(r => r.sku === 'NOPE').state === 'skip');
  U.el('lcUpCheck'); U.el('lcUpApply'); U.el('lcUpMsg');
  await U.lcUpSend(false);
  const checks = U.calls.filter(c => c.lfix === 'patch');
  ok('Check sends previews only', checks.length === 1 && checks[0].apply === false && r1.state === 'checked');
  const done = U.lcUpSend(true);
  await U.SQ.run.checked;
  ok('Apply all opens the Amazon check popup: Amazon checks the row again first (apply false), nothing sent yet', U.calls.filter(c => c.lfix === 'patch').length === 2 && !U.calls.some(c => c.lfix === 'patch' && c.apply)
    && U.SQ.run.screens !== null && U.SQ.screens.slice(-1)[0] === 'Listing Content upload');
  await U.sqApprove();
  U.sqClose();
  await done;
  const applies = U.calls.filter(c => c.lfix === 'patch' && c.apply);
  ok('Approve & send sends the checked row for real, and nothing else', applies.length === 1 && applies[0].sku === 'RTC1-6090' && r1.state === 'sent');
  const BadRules = load({ cat, content });
  await BadRules.lcUpload({ name: 'b.xlsx', arrayBuffer: async () => BadRules.lcXlsx([head, ['RTC1-6090', '', 'y'.repeat(230), '', '', '', '', '']]).buffer });
  ok('a row the rules refuse (title over 200) is never sent', BadRules.getUp().rows[0].state === 'bad');
  await BadRules.lcUpSend(true);
  ok('…not even on Apply all (no popup either)', !BadRules.calls.some(c => c.lfix === 'patch') && !BadRules.SQ.run);
  const Stops = load({ cat, content: Object.fromEntries([1, 2, 3, 4, 5].map(i => ['S' + i, content['RTC1-6090']])), post: () => ({ ok: false, error: 'nope' }) });
  await Stops.lcUpload({ name: 's.xlsx', arrayBuffer: async () => Stops.lcXlsx([head].concat([1, 2, 3, 4, 5].map(i => ['S' + i, '', 'Title ' + i, '', '', '', '', '']))).buffer });
  const stopped = Stops.lcUpSend(true);
  await Stops.SQ.run.checked;
  ok('Amazon says no to all 5 in its check: "0 Amazon will accept · 5 Amazon says no" — nothing can be sent', Stops.SQ.run.jobs.every(j => j.state === 'no') && !Stops.calls.some(c => c.lfix === 'patch' && c.apply));
  Stops.sqClose();
  await stopped;
  ok('…each row says why', Stops.getUp().rows.every(r => r.state === 'fail' && /Amazon says no: nope/.test(r.msg)), JSON.stringify(Stops.getUp().rows.map(r => r.msg)));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
