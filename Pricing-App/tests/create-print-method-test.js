/* Create Listing — PRINT METHOD: say only how THIS product is made, every product type (5 Dec 2026, src/app/listing/print-method.js).
 *   Step 2 "How is it made?" (Hand block print · Screen print · Digital print · Embroidered · Woven / Jacquard · Tie-dye · Solid / plain ·
 *   Other); what the reference / copied SKU / family say is only SUGGESTED; not answered → no method words at all (a warning).
 *   ONE BUILT-IN WORD LIST PER METHOD: a method's words only where it is the row's method; hand-only claims only for hand block; "print"
 *   only for hand block, screen and digital. Title, bullets + headings, description, Item Highlights, search terms, template columns,
 *   copied text and the AI follow it. Check rows: another method / a hand claim = an ERROR with [Change to …] [Take it out].
 *   node tests/create-print-method-test.js */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ----- our listings: hand block printed, as ours are ----- */
const items = { SP: {}, CPC: {} };
const COLS = ['Forest Green', 'Airforce Blue', 'Apple Red', 'Dark Salmon', 'Navy Blue', 'Mustard', 'Teal', 'Rose', 'Sage'];
const TS_HEADS = ['HAND BLOCK PRINTED CHRISTMAS TREE SKIRT –', 'AVAILABLE IN 40, 60 & 70 INCH SIZES –', 'COTTON FABRIC FOR HOLIDAY DECOR –', 'REUSABLE & EASY TO MAINTAIN –', 'THOUGHTFUL HOLIDAY GIFT FOR HOME DECOR LOVERS –'];
for (let i = 0; i < 30; i++) {
  const c = COLS[i % COLS.length], z = [40, 60, 70][i % 3];
  items.SP[`RCTS-${100 + i}-${z}`] = { pt: 'TREE_SKIRT', asin: i === 0 ? 'B0TSREF001' : undefined, t: `Ridhi ${c} Hand Block Printed Cotton Christmas Tree Skirt ${z} Inch`, va: { color: c, size: `${z} Inch`, material: 'Cotton', number_of_items: '1', item_shape: 'Round' },
    bl: TS_HEADS.map(h => `${h} Add handcrafted charm to your holiday tree with a soft cotton skirt, hand block printed by artisans with carved wooden blocks.`), d: 'A hand block printed Christmas tree skirt for your holiday decor, handmade by artisans.',
    kw: 'christmas tree skirt holiday decor xmas farmhouse rustic boho vintage tree mat collar stand cover festive season block print handmade', upd: 1000 + i };
}
for (let i = 0; i < 12; i++) items.CPC[`CPCP-${i}`] = { pt: 'DECORATIVE_PILLOW_COVER', t: `CPC ${COLS[i % 9]} Hand Block Print Cotton Throw Pillow Cover 18x18 Inch`, va: { color: COLS[i % 9], size: '18x18', material: 'Cotton' },
  bl: ['WHAT YOU GET - One pillow cover with an envelope closure.', 'THE PRINT - Hand block printed.', 'THE FABRIC - Soft cotton.', 'EASY CARE - A gentle wash.', 'GIFT - For a friend.'], d: 'A pillow cover.', kw: 'pillow cover cushion cover throw pillow envelope', upd: 2000 + i };
['Indigo', 'Mustard', 'Sage', 'Rose', 'Teal'].forEach((c, i) => {
  items.SP[`RTQ-${i}`] = { pt: 'TOTE_BAG', t: `Ridhi ${c} Hand Block Print Cotton Reusable Shoulder Tote Bag 15x16 Inch`, va: { color: c, size: '15x16 Inch', material: 'Cotton' }, bl: ['Roomy Size: carry your groceries.', 'Strong Handles: for daily errands.', 'Hand Block Print: made by artisans.', 'Soft Cotton: light.', 'Gift: for her.'], d: 'A tote bag.', kw: 'tote bag shopping bag grocery', upd: 3000 + i };
  items.SP[`RAPX-${i}`] = { pt: 'APRON', t: 'Ridhi Hand Block Print Cotton Kitchen Apron for Women with Front Pocket', va: { color: c, size: '28x32', material: 'Cotton' }, bl: ['Fits Most: adjustable neck strap.', 'Hand Block Print: by artisans.', 'Front Pocket: for your tools.', 'Cotton: soft and breathable.', 'Gift: for cooks.'], d: 'An apron.', kw: 'apron kitchen cooking', upd: 4000 + i };
  items.SP[`RCNS-${i}`] = { pt: 'CLOTH_NAPKIN', t: `Ridhi ${c} Hand Block Print Cloth Napkins, 18x18 Inch, Set of 4`, va: { color: c, size: '18" x 18" (Set of 4)', material: 'Cotton', number_of_items: '4' }, bl: ['Premium 100% Cotton Quality – soft napkins.', 'Elegant Farmhouse Style – for the table.', 'Hand Block Printed – by artisans.', 'Easy Care – machine wash.', 'Perfect Gift – for hosts.'], d: 'Cloth napkins.', kw: 'cloth napkins dinner napkins', upd: 5000 + i };
  items.SP[`RTR-${i}`] = { pt: 'TABLE_RUNNER', t: `Ridhi ${c} Hand Block Print Cotton Table Runner 13x72 Inch`, va: { color: c, size: '13x72 Inch', material: 'Cotton' }, bl: ['SIZE – 13x72 inch runner.', 'PRINT – hand block printed.', 'FABRIC – cotton.', 'CARE – washable.', 'GIFT – for hosts.'], d: 'A runner.', kw: 'table runner', upd: 6000 + i };
  items.SP[`RTM-${i}`] = { pt: 'PLACEMAT', t: `Ridhi ${c} Hand Block Print Cotton Placemats 13x19 Inch Set of 4`, va: { color: c, size: '13x19 Inch (Set of 4)', material: 'Cotton', number_of_items: '4' }, bl: ['SET OF 4 – four placemats.', 'PRINT – hand block printed.', 'FABRIC – cotton.', 'CARE – washable.', 'GIFT – for hosts.'], d: 'Placemats.', kw: 'placemats', upd: 7000 + i };
});

async function page(pt, wb, o) {
  o = o || {};
  const C = await setup({ tab: o.tab || 'new', items });
  C.CPY_SEASON.today = new Date(2026, 11, 5);
  if (pt !== 'TABLECLOTH') await C.ffTemplateUpload(file(`${pt}.xlsm`, new Uint8Array(tablecloth2({ pt, brands: wb.brandName === 'CPC' ? null : ['Ridhi'] }))));
  Object.assign(C.cwWb(), Object.assign({ material: '100% Cotton', price: '39.99' }, wb)); C.cwSync();
  C.getCL().pt = pt; C.cwSync(); C.getCL().pt = pt;
  C.cnS().comps = [];
  C.getCL().step = 2;
  if (o.ref) await C.cpyRefUse(o.ref);
  return C;
}
const DATA = /^Red in Excel|^Required|^Conditionally required|^No price|^UPC|^Fulfilment|^Size: choose the size word/;
async function flow(pt, wb, o) {
  const C = await page(pt, wb, o);
  await C.cnGenerate({ ai: true });
  const g = C.cnS().gen;
  await C.cnUse();
  await C.cwClick({ dataset: { cw: 'next' }, disabled: false });
  Object.assign(C.ffS(), { prefix: 'RX', exempt: true, fulfil: 'FBA', parentSku: 'RX-P' }); C.ffChanged(); await wait(10);
  const chk = C.ffCheck();
  return { C, g, chk, text: chk.errs.filter(e => !DATA.test(e.msg)) };
}
// every text the listing gets: the chosen title, the ticked bullets, the description, Item Highlights, the search terms — and every row's
const textsOf = r => {
  const C = r.C, g = r.g, out = [['title', g.titles[g.pick].text], ['hl', g.hl.text], ['desc', g.desc.text], ['kw', g.kw.text]].concat(g.bullets.filter((b, i) => g.on[i]).map((b, i) => [`bullet ${i + 1}`, b.text]));
  C.ffRows().filter(x => !x.parent).forEach(x => { const c = C.ffContent(x); out.push([`${x.key} title`, c.title], [`${x.key} kw`, c.kw], [`${x.key} hl`, c.hl], [`${x.key} desc`, c.desc]); c.bullets.forEach((b, i) => out.push([`${x.key} bullet ${i + 1}`, b])); });
  return out;
};
const badIn = (C, list, m) => list.map(([w, t]) => [w, C.pmBad(t, m, { kw: /kw$/.test(w) }).map(h => h.said)]).filter(x => x[1].length);

(async () => {
  console.log('== 1 · every method × tablecloth, tote, tree skirt, napkins: only that method\'s words, 0 errors ==');
  const TYPES = [
    ['TABLECLOTH', { brandName: 'CPC', product: 'Tablecloth', colours: 'Amalfi Blue = 512', sizes: '90x60\n90 Round' }],
    ['TOTE_BAG', { brandName: 'Ridhi', product: 'Tote Bag', colours: 'Indigo = 305', sizes: '15x16' }],
    ['TREE_SKIRT', { brandName: 'Ridhi', product: 'Tree Skirt', colours: 'Sea Green = 75', sizes: '60\n70' }],
    ['CLOTH_NAPKIN', { brandName: 'Ridhi', product: 'Cloth Napkins', colours: 'Sage = 410', sizes: '18x18', setN: '4' }],
  ];
  const WANT = { block: /hand block print/i, screen: /screen print/i, digital: /digital(?:ly)? print/i, emb: /embroider/i };
  const SAMPLE = {};
  for (const k of ['digital', 'block', 'screen', 'emb', 'solid']) {
    for (const [pt, wb] of TYPES) {
      const r = await flow(pt, Object.assign({ method: k }, wb));
      const C = r.C, m = C.pmNow(), all = textsOf(r), bad = badIn(C, all, m);
      ok(`${k} × ${pt}: every text holds only ${m.label}'s words (title, bullets, description, Item Highlights, search terms, every row)`, !bad.length, JSON.stringify(bad));
      ok(`${k} × ${pt}: 0 errors in Check rows from the text`, !r.text.length, r.text.map(e => `${e.col}: ${e.msg}`).join(' | '));
      const joined = all.map(x => x[1]).join(' \u0001 ');
      if (WANT[k]) ok(`${k} × ${pt}: the text says how it is made (${WANT[k]})`, WANT[k].test(joined), r.g.titles[r.g.pick].text);
      else ok(`${k} × ${pt}: solid / plain — no print, no hand claim, no method anywhere`, !C.pmHits(joined).length, C.pmHits(joined).map(h => h.said).join(', '));
      if (pt === 'TABLECLOTH') SAMPLE[k] = r;
    }
  }
  // the report table: method → example title / heading / one bullet sentence / keywords added
  console.log('\n    method       | title | make heading | make sentence | keywords');
  Object.entries(SAMPLE).forEach(([k, r]) => {
    const g = r.g, bl = g.bullets.filter((b, i) => g.on[i]).map(b => b.text), mk = bl.find(b => /print|embroider|woven|solid|stitched/i.test(b)) || '';
    const head = (r.C.fyHead(mk) || { raw: '' }).raw, sen = (mk.match(/[^.]*(?:print|embroider|stitch|solid)[^.]*\./i) || [''])[0].trim();
    console.log(`    ${k.padEnd(12)} | ${g.titles[g.pick].text} | ${head} | ${sen.slice(0, 110)} | ${(g.kw.fixed || []).filter(x => /added/.test(x)).join(' ')}`);
  });

  console.log('\n== 2 · a reference that says hand block, a row that is digital: no hand block or handmade words anywhere ==');
  {
    const r = await flow('TREE_SKIRT', { method: 'digital', brandName: 'Ridhi', product: 'Tree Skirt', colours: 'Sea Green = 75', sizes: '60' }, { ref: 'B0TSREF001' });
    const C = r.C, m = C.pmNow(), all = textsOf(r), joined = all.map(x => x[1]).join(' \u0001 ');
    ok('the reference is on (its format, its headings)', C.cpyRefOn && C.cpyRefOn());
    ok('no hand block / block print / wooden blocks / handmade / handcrafted / artisan anywhere', !/block|handmade|handcraft|artisan|wooden/i.test(joined), (joined.match(/.{30}(?:block|handmade|handcraft|artisan|wooden).{30}/i) || [''])[0]);
    ok('…the reference\'s make heading follows the method ("HAND BLOCK PRINTED CHRISTMAS TREE SKIRT –" → "DIGITALLY PRINTED CHRISTMAS TREE SKIRT –")', r.g.bullets.some(b => /^DIGITALLY PRINTED CHRISTMAS TREE SKIRT –/.test(b.text)), r.g.bullets.map(b => (C.fyHead(b.text) || {}).raw).join(' | '));
    ok('…the title says Digital Print', /Digital Print/.test(r.g.titles[r.g.pick].text), r.g.titles[r.g.pick].text);
    ok('…0 errors from the text; the bad words list is empty', !r.text.length && !badIn(C, all, m).length, r.text.map(e => e.msg).join(' | '));
    // the AI request: told the method and every word it must not use
    const d = C.cnAiFacts(C.cnFacts());
    ok('the AI is told: method Digital print; never hand block print / handmade / artisan (in avoid and the vocabulary)', d.method && d.method.is === 'Digital print' && ['hand block print', 'handmade', 'artisan'].every(w => d.method.never.includes(w) && d.avoid.includes(w)) && d.ours.method === 'Digital print', JSON.stringify(d.method));
  }

  console.log('== 3 · not chosen: no method words; Fill for all rows and Check rows say "How is it made?" (a warning) ==');
  {
    const r = await flow('TABLECLOTH', { brandName: 'CPC', product: 'Tablecloth', colours: 'Amalfi Blue = 512', sizes: '90x60' });
    const C = r.C, all = textsOf(r), hits = C.pmHits(all.map(x => x[1]).join(' \u0001 '));
    ok('no method words, no "print", no hand claim in any text', !hits.length, hits.map(h => h.said).join(', '));
    ok('Check rows: a WARNING "How is it made? Not chosen yet", never an error', r.chk.warns.some(w => /How is it made\? Not chosen yet/.test(w.msg)) && !r.chk.errs.some(e => /How is it made/.test(e.msg)) && !r.text.length);
    ok('"You need to fill: … How is it made? (Step 2)"', C.ffYouNeed(C.ffRows(), null).includes('How is it made? (Step 2)'));
    ok('Fill for all rows shows "How is it made?" with the choices', /data-pm-fill/.test(C.pmFillHtml()) && /data-pm-k="digital"/.test(C.pmFillHtml()));
    ok('template: Is Handmade / Printing method left empty, Special Features never "Hand Block Printed"', C.pmHandWant().length === 0 && C.pmPrintWant().length === 0 && C.pmFeatWant().want.length === 0);
    // chosen there → every text follows it
    C.pmSet('screen');
    ok('chosen in Fill for all rows (Screen print): the answer is kept, the message says the text follows it', C.cwWb().method === 'screen' && /How it is made: Screen print/.test(C.getCL().msg));
  }

  console.log('== 4 · a false claim typed by hand: a red error with [Change to …] and [Take it out] that work ==');
  {
    const r = await flow('TABLECLOTH', { method: 'digital', brandName: 'CPC', product: 'Tablecloth', colours: 'Amalfi Blue = 512', sizes: '90x60' });
    const C = r.C, row0 = C.ffRows().find(x => !x.parent), c0 = C.ffContent(row0);
    const fresh = () => C.ffRows().find(x => x.key === row0.key);               // the row as it is now (its own text: an override)
    const row = { key: row0.key };
    const b = c0.bullets.slice();
    b[0] = 'PRINT – This tablecloth is hand block printed. Each piece is printed by hand with carved wooden blocks. It adds color to every table.';
    C.ffS().over[row.key] = Object.assign({}, C.ffS().over[row.key] || {}, { bullets: b, title: c0.title.replace('Digital Print', 'Hand Block Print'), kw: c0.kw + ' handmade' });
    C.ffChanged(); await wait(10);
    let chk = C.ffCheck();
    const e1 = chk.errs.find(e => e.col === 'Bullets' && /hand block printed/.test(e.msg)), et = chk.errs.find(e => e.col === 'Title'), ek = chk.errs.find(e => e.col === 'Search terms');
    ok('bullet 1: an ERROR naming the words — "a false claim", the method said', e1 && /this product is digital print \(a false claim\)/.test(e1.msg) && /printed by hand|wooden blocks/.test(e1.msg), JSON.stringify(chk.errs.map(e => e.msg)));
    ok('the title "Hand Block Print": an error; the search terms "handmade": an error (a hand-only claim)', et && /hand block print/i.test(et.msg) && ek && /handmade/.test(ek.msg) && /hand-only claim/.test(ek.msg), JSON.stringify([et, ek]));
    const html = C.ffActHtml({ first: e1, keys: [row.key] });
    ok('the buttons: [Change to digital print] [Take it out]', /data-ff="pmfix"[^>]*>Change to digital print</.test(html) && /data-ff="pmdrop"/.test(html), html);
    C.pmRowFix('pmfix', { ffKeys: JSON.stringify([row.key]), ffF: 'bullets', ffI: '0' });
    const nb = C.ffContent(fresh()).bullets[0];
    ok('Change to digital print: "hand block printed" → "digitally printed"; the sentence that cannot be said truly (wooden blocks) goes', /This tablecloth is digitally printed\./.test(nb) && !/wooden|by hand/.test(nb) && /It adds color to every table\./.test(nb), nb);
    C.pmRowFix('pmfix', { ffKeys: JSON.stringify([row.key]), ffF: 'title', ffI: '-1' });
    ok('…the title: "Hand Block Print" → "Digital Print"', /Digital Print/.test(C.ffContent(fresh()).title) && !/Block/.test(C.ffContent(fresh()).title), C.ffContent(fresh()).title);
    C.pmRowFix('pmdrop', { ffKeys: JSON.stringify([row.key]), ffF: 'kw', ffI: '-1' });
    ok('Take it out: "handmade" out of the search terms', !/handmade/.test(C.ffContent(fresh()).kw), C.ffContent(fresh()).kw);
    chk = C.ffCheck();
    ok('Check rows is clean again (no print-method error)', !chk.errs.some(e => /false claim/.test(e.msg)), chk.errs.filter(e => /false claim/.test(e.msg)).map(e => e.msg).join(' | '));
  }

  console.log('== 4b · a row made another way (step 3, only if needed): its own text follows its own method ==');
  {
    const r = await flow('TABLECLOTH', { method: 'block', brandName: 'CPC', product: 'Tablecloth', colours: 'Amalfi Blue = 512\nSage = 410', sizes: '90x60' });
    const C = r.C, kids = C.ffRows().filter(x => !x.parent), k1 = kids[1].key;
    C.getFF().sel = k1;
    ok('the row editor offers "How is it made (this row)" — same as all rows (Hand block print)', /data-ff-pm="1"/.test(C.pmRowHtml(kids[1])) && /same as all rows \(Hand block print\)/.test(C.pmRowHtml(kids[1])));
    C.ffInput({ dataset: { ffPm: '1' }, value: 'digital' }); await wait(10);
    const row = C.ffRows().find(x => x.key === k1), c = C.ffContent(row), m = C.pmRowM(row);
    const all = [c.title, c.desc, c.hl].concat(c.bullets);
    ok('that row: Digital print — its title "Digital Print", no hand block / handmade / artisan word in its text', m.k === 'digital' && /Digital Print/.test(c.title) && all.every(t => !C.pmBad(t, m).length) && !C.pmBad(c.kw, m, { kw: true }).length, c.title);
    const other = C.ffContent(C.ffRows().find(x => x.key === kids[0].key));
    ok('…the other row stays hand block printed', /Block Print/.test(other.title), other.title);
    const chk = C.ffCheck();
    ok('…Check rows: 0 errors from the text on either row', !chk.errs.filter(e => !DATA.test(e.msg)).length, chk.errs.map(e => e.msg).join(' | '));
    const cells = C.ffCells(row, C.getFF().tpl.TABLECLOTH, C.ffAttrPlain(), '');
    const hand = C.getFF().tpl.TABLECLOTH.cols.findIndex(x => /^compliance_is_handmade/.test(C.ffBare(x.name).toLowerCase()) && !C.ffConcept(x.name).other);
    ok('…its template cells: Is Handmade "No" (the other row: "Yes")', hand < 0 || (cells[hand] === 'No' && C.ffCells(C.ffRows().find(x => x.key === kids[0].key), C.getFF().tpl.TABLECLOTH, C.ffAttrPlain(), '')[hand] === 'Yes'), hand >= 0 ? cells[hand] : 'no column');
  }

  console.log('== 5 · suggest, never assume (Existing listing: the copied SKU, the family) ==');
  {
    const C = await setup({ tab: 'clone', items });
    Object.assign(C.cwWb(), { brandName: 'Ridhi' }); C.cwSync();
    await C.clClone('RTC211-6090');
    const sug = C.pmSuggest(), h = C.pmStep2Html();
    ok('the copied SKU says "Hand Block Print": offered, not used — "From the copied SKU RTC211-6090: Hand block print — same for this product? [Yes] [Change]"', sug.some(s => /copied SKU RTC211-6090/.test(s.label) && s.k === 'block') && /From the copied SKU RTC211-6090: <b>Hand block print<\/b>.*data-pm="set" data-pm-k="block"[^>]*>Yes/.test(h) && !C.pmNow(), h.slice(0, 500));
    Object.assign(C.cwWb(), { colours: 'Rose', sizes: '60x60' }); C.cwSync();
    await C.clPrepare();
    const a = C.getCL().ai;
    // (13 Dec 2026) the ditto: the Copy-from SKU's title word for word — how it is made is OUR value only once answered
    ok('Prepare before the answer: the Copy-from SKU\'s title word for word — its "Hand Block Print" stays (Step 2 asks; nothing assumed for us)', /Hand Block Print/.test(a.title.text) && a.title.by === 'model', a.title.text);
    C.pmSet('digital');
    const t = C.getCL().ai.title.text;
    ok('Yes for another method (Digital print): the prepared title follows it at once', !/block/i.test(t), t);
    await C.clPrepare();
    const a2 = C.getCL().ai, j2 = [a2.title.text, a2.bullets.text.join(' '), a2.desc.text, a2.hl ? a2.hl.text : '', a2.kw.text].join(' ');
    const pmLeft = C.pmRowProblems({ key: 'x', over: {} }, { title: a2.title.text, bullets: a2.bullets.text, desc: a2.desc.text, hl: a2.hl ? a2.hl.text : '', kw: a2.kw.text });
    ok('Prepare again (Digital print answered): "Digital Print" in the title (our value, like the colour) — the copied sentences are not rewritten: each one with another method\'s words is shown with "Change to digital print" / "Take it out"', /Digital Print/.test(a2.title.text) && !/block/i.test(a2.title.text) && a2.bullets.by === 'model' && pmLeft.every(p => p.f !== 'title') && (!pmLeft.length || /Change to digital print/.test(C.pmActHtml(pmLeft[0], 'x'))), a2.title.text + ' :: ' + pmLeft.map(p => p.msg).join(' | '));
    // the family's children disagree → said, never chosen
    const kids = [{ sku: 'A', t: 'Ridhi Red Hand Block Print Tablecloth' }, { sku: 'B', t: 'Ridhi Blue Embroidered Tablecloth' }, { sku: 'C', t: 'Ridhi Rose Hand Block Print Tablecloth' }];
    ok('a listing naming two methods: no suggestion of one (pmListingKind: Hand block + Embroidered)', C.pmListingKind({ t: 'Ridhi Red Tablecloth', bl: ['Hand block printed and embroidered by hand.'] }).k === '');
    ok('children that disagree: 2 hand block, 1 embroidered — counts, no single suggestion', (() => { const k = kids.map(C.pmListingKind).map(x => x.k); return k.join() === 'block,emb,block'; })());
  }

  console.log('== 6 · the template\'s columns: only a valid value that matches ==');
  {
    const C = await page('TABLECLOTH', { method: 'digital', brandName: 'CPC', product: 'Tablecloth', colours: 'Amalfi Blue = 512', sizes: '90x60' });
    ok('digital: Is Handmade "No", no Printing method (Amazon\'s list holds only hand-printed values), Special Features never Hand Block Printed / Handmade', C.pmHandWant().join() === 'No' && C.pmPrintWant().length === 0 && !C.pmFeatWant().want.some(w => /block|handmade/i.test(w)) && !C.pmFeatWant().near);
    ok('…a list value matching the method is picked; another method\'s never', C.pmColPick({ valid: ['Hand Block Printed', 'Digital Printed', 'Handmade'] }, C.pmNow()) === 'Digital Printed' && C.pmColPick({ valid: ['Hand Block Printed', 'Handmade'] }, C.pmNow()) === '');
    const cols = [{ name: 'special_feature#1.value', valid: ['Hand Block Printed', 'Digital Printed'] }, { name: 'compliance_is_handmade#1.value', valid: ['Yes', 'No'] }, { name: 'compliance_printing_method#1.value', valid: ['Other Hand Printed'] }];
    const out = C.pmCellsFix({ key: 'x', over: {} }, { cols }, ['Hand Block Printed', 'Yes', 'Other Hand Printed']);
    ok('a copied "Hand Block Printed" / "Yes" / "Other Hand Printed" on a digital row → "Digital Printed" / "No" / empty', out.join('|') === 'Digital Printed|No|', out.join('|'));
    C.pmSet('block');
    ok('hand block: Is Handmade "Yes", Printing method "Other Hand Printed", Special Features Hand Block Printed + Handmade (closest allowed)', C.pmHandWant().join() === 'Yes' && C.pmPrintWant().join() === 'Other Hand Printed' && C.pmFeatWant().want.join() === 'Hand Block Printed,Handmade' && C.pmFeatWant().near);
  }

  console.log('== 7 · the word lists: built in, never learned ==');
  {
    const C = await setup({ tab: 'new', items });
    const g = k => C.pmGet(k);
    ok('hand block: "hand block printed", "Bagru", "Dabu", "carved wooden blocks", "handmade", "artisans", "printed" — all allowed', !C.pmBad('Hand block printed in Bagru with Dabu, carved wooden blocks, handmade by artisans; printed.', g('block')).length);
    ok('digital: "digitally printed", "HD print", "printed" allowed; "handmade", "artisan", "block print", "Sanganeri" never', !C.pmBad('Digitally printed, an HD print, printed crisp.', g('digital')).length && C.pmBad('Handmade by artisans, block print, Sanganeri.', g('digital')).length === 4);
    ok('embroidered: "embroidered", "stitched design" allowed; "printed" never (not a print)', !C.pmBad('Embroidered, a stitched design.', g('emb')).length && C.pmBad('The print looks crisp.', g('emb')).length === 1);
    ok('woven: "jacquard", "woven pattern", "yarn-dyed" allowed; "printed", "tie-dye" never', !C.pmBad('A jacquard woven pattern, yarn-dyed.', g('woven')).length && C.pmBad('Printed tie-dye.', g('woven')).length === 2);
    ok('solid / plain: no print word, no hand claim, no method', C.pmBad('Printed, embroidered, handmade.', g('solid')).length === 3);
    ok('"hand wash", "hand towel" are never a hand claim; "blueprint" / "printable" never a print word', !C.pmHits('Hand wash cold. A hand towel. A blueprint, printable.').length);
    ok('search terms: a word alone names its method ("block", "digital", "jacquard")', C.pmBad('tablecloth block cotton jacquard', g('digital'), { kw: true }).map(h => h.said).join() === 'block,jacquard');
    ok('Other (typed "Hand embroidered"): embroidered + hand claims allowed, "printed" never', !C.pmBad('Hand embroidered, handmade by artisans.', C.pmGet('other', 'Hand embroidered')).length && C.pmBad('Printed.', C.pmGet('other', 'Hand embroidered')).length === 1);
    ok('the rewrite keeps the form and case: "HAND BLOCK PRINTED" → "DIGITALLY PRINTED", "Hand Block Print" → "Digital Print", "a hand block printed" → "a digitally printed"', C.pmFixWords('HAND BLOCK PRINTED', g('digital')).text === 'DIGITALLY PRINTED' && C.pmFixWords('Ridhi Hand Block Print Tablecloth', g('digital'), { title: true }).text === 'Ridhi Digital Print Tablecloth' && C.pmFixWords('a hand block printed cloth', g('emb')).text === 'an embroidered cloth');
    ok('a heading of only method words → the method\'s own ("VIBRANT DIGITAL PRINT –"); not chosen → our design heading', C.pmHead('HAND BLOCK PRINTED –', g('digital')) === 'VIBRANT DIGITAL PRINT –' && C.pmHead('HAND BLOCK PRINTED –', null) === 'UNIQUE DESIGN –');
    ok('"Allow \'block print design\' as a style word … for digital prints": OFF by default', !C.pmStyleOn('Ridhi', 'TABLECLOTH') && C.pmBad('block print design tablecloth', g('digital'), { kw: true }).length > 0 && !C.pmBad('block print design tablecloth', g('digital'), { kw: true, style: true }).length);
    C.getCL().pt = 'TREE_SKIRT'; C.getCL().brandName = 'Ridhi';
    const sp = C.pmSpell('Ridhi', 'TREE_SKIRT');
    ok('our spelling learned per brand + type: Ridhi tree skirts write "Hand Block Printed" (30 of 30)', sp.block && sp.block.w === 'Hand Block Printed' && sp.block.n === 30, JSON.stringify(sp));
    const words = C.pmWordsHtml({ pt: 'TREE_SKIRT', brand: 'Ridhi', cat: 'tree skirt', shapeOk: true });
    ok('the Words card shows how our titles spell it, the words never said, the switch and the report', /Hand Block Printed \(30\)/.test(words) && /data-pm-never/.test(words) && /data-pm-style/.test(words) && /data-pm-report/.test(words), words.slice(0, 300));
  }

  console.log('== 8 · the manager\'s report (read-only) ==');
  {
    const C = await setup({ tab: 'new', items: { SP: Object.assign({}, items.SP, { 'RX-TWO': { pt: 'TOTE_BAG', t: 'Ridhi Red Hand Block Print Tote Bag', bl: ['Digitally printed for sharp detail.'], va: {} } }), CPC: items.CPC } });
    const R = C.pmReport([['Ridhi', 'SP'], ['CPC', 'CPC']]);
    const ts = R.rows.find(x => x.brand === 'Ridhi' && x.pt === 'TREE_SKIRT'), tote = R.rows.find(x => x.brand === 'Ridhi' && x.pt === 'TOTE_BAG');
    ok('per brand + type: how many name each method (Ridhi tree skirts: 30 hand block)', ts && ts.n === 30 && ts.by.block === 30, JSON.stringify(ts));
    ok('the SKUs whose text names two methods (RX-TWO: hand block + digital)', tote && tote.two === 1 && R.two.some(x => x.sku === 'RX-TWO' && x.kinds.join() === 'block,digital'), JSON.stringify(R.two));
    ok('as a table and as text (pmReportText)', /data-pm-rep/.test(C.pmReportHtml('Ridhi')) && /RX-TWO/.test(C.pmReportHtml('Ridhi')) && /Ridhi · TREE_SKIRT: 30 listings — Hand block print 30/.test(C.pmReportText()));
  }

  console.log('== 9 · "0 errors on Sellora\'s own text" for all 9 types, digital print ==');
  const NINE = [
    ['TREE_SKIRT', { brandName: 'Ridhi', product: 'Tree Skirt', colours: 'Sea Green = 75\nRed = 211', sizes: '40\n60\n70' }],
    ['CLOTH_NAPKIN', { brandName: 'Ridhi', product: 'Cloth Napkins', colours: 'Assorted = 308', sizes: '18x18', setN: '8', setDesigns: '8', setMix: 'mixed' }],
    ['TABLECLOTH', { brandName: 'CPC', product: 'Tablecloth', colours: 'Amalfi Blue = 512', sizes: '90x60\n90 Round' }],
    ['TOTE_BAG', { brandName: 'Ridhi', product: 'Tote Bag', colours: 'Indigo = 305', sizes: '15x16\n16x16' }],
    ['DECORATIVE_PILLOW_COVER', { brandName: 'CPC', product: 'Pillow Cover', colours: 'Indigo = 305', sizes: '18x18\n20x20' }],
    ['APRON', { brandName: 'Ridhi', product: 'Apron', colours: 'Indigo = 305', sizes: '28x32' }],
    ['STOCKING', { brandName: 'Ridhi', product: 'Christmas Stocking', colours: 'Red = 211', sizes: '18 Inch' }],
    ['TABLE_RUNNER', { brandName: 'Ridhi', product: 'Table Runner', colours: 'Sage = 410', sizes: '13x72\n13x90' }],
    ['PLACEMAT', { brandName: 'Ridhi', product: 'Placemats', colours: 'Sage = 410', sizes: '13x19', setN: '4' }],
  ];
  for (const [pt, wb] of NINE) {
    const r = await flow(pt, Object.assign({ method: 'digital' }, wb));
    ok(`${pt} (digital print): 0 errors in Check rows from Sellora's own text; no hand block word`, !r.text.length && !badIn(r.C, textsOf(r), r.C.pmNow()).length, r.text.map(e => `${e.col}: ${e.msg}`).join(' | '));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
