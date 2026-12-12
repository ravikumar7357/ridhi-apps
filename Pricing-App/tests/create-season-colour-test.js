/* Create Listing — 2 fixes for EVERY product type (5 Dec 2026, listing-copy.js / listing-ai.js / create-listing.js / family-format.js /
 * flat-file.js):
 *   1 USES vs OCCASIONS / SEASONS: learned uses (beach, work, groceries, the sofa, baking …) are kept apart from occasions and seasons
 *     (Easter, Halloween, Christmas, Mother's Day, Summer … birthday, wedding, party, housewarming); a use sentence ("Use it for …",
 *     "perfect for …") names only uses; occasions go in the occasion / gift bullet, the description's occasion line and Item Highlights —
 *     a season only while in season (Listing Rules' calendar), year-round words any day. AI and copied text: season words out of use
 *     sentences, out-of-season names out (cpySeasonFix); Check rows: an error for what is left.
 *   2 THE OLD COLOUR IN A COPIED TITLE: found as the title writes it ("Steel Blue" for the attribute "Light Steel Blue"; a single word
 *     right after the brand), replaced by the row's colour — never two colours; Check rows: an error for another row's / the copied
 *     listing's / a sibling's colour in the title, bullets, description or Item Highlights.
 *   The day is fixed: 5 Dec 2026 (Christmas, New Year's, Winter in season; Easter, Halloween, Mother's Day, Summer, Thanksgiving not).
 *   node tests/create-season-colour-test.js */
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const DAY = new Date(2026, 11, 5);
const OUT = /\b(?:[Ee]aster|[Hh]alloween|[Mm]other['’]?s [Dd]ay|[Vv]alentine|[Ss]ummer|[Tt]hanksgiving|[Ss]pring|Fall|Autumn|Labor Day|4th of July)\b/;   // "a graceful fall" is no season

/* ----- the listing cache: our listings that mix uses with seasons (as our real tote bags do: "Perfect for DIY, Valentine's Day, Mother's
 * Day, Easter, Halloween, and Christmas") ----- */
const items = { SP: {}, CPC: {} };
['Indigo', 'Mustard', 'Sage', 'Rose', 'Teal'].forEach((c, i) => {
  items.SP[`RTS0${i + 1}`] = { pt: 'TOTE_BAG', t: `Ridhi ${c} Hand Block Print Cotton Tote Bag 15x16 Inch`, psku: `RTS-P${i}`, va: { color: c, size: '15x16 Inch' },
    bl: ['Roomy Size: Perfect for the beach, work, Easter, Halloween and Mother\'s Day.', 'Everyday Use: Great for groceries, books, Christmas and summer trips.', 'Gift Ready: A gift for her.'], d: 'A tote for every day, for the market, Thanksgiving and Christmas.' };
});
for (let i = 1; i <= 5; i++) items.CPC[`CPCS0${i}`] = { pt: 'DECORATIVE_PILLOW_COVER', t: 'CPC Indigo Hand Block Print Cotton Pillow Cover 18x18 Inch', psku: `CPCS-P${i}`, va: { color: 'Indigo' },
  bl: ['WHAT YOU GET - One pillow cover for the sofa, the bedroom, Valentine\'s Day, Easter and Christmas.', 'EASY CARE - Machine wash cold.'], d: 'Great for the couch, reading nooks, Halloween and Christmas.' };
for (let i = 1; i <= 5; i++) items.SP[`RAS0${i}`] = { pt: 'APRON', t: 'Ridhi Indigo Hand Block Print Cotton Apron for Women', psku: `RAS-P${i}`, va: { color: 'Indigo' },
  bl: ['Fits Most: Perfect for baking, grilling, Thanksgiving, Christmas and Mother\'s Day.', 'Easy Care: Machine wash.'] };
// Existing listing: copied SKUs whose colour attribute differs from how their title writes it
items.SP['RTBZ-327'] = { pt: 'TOTE_BAG', t: 'Ridhi Steel Blue Hand Block Print Cotton Zipper Tote Bag 17.7x14.6x6.7 in', psku: 'RTBZ-P', va: { color: 'Light Steel Blue', size: '17.7x14.6x6.7 (Set of 1)' },
  bl: ['Premium Fabric – Hand block printed Steel Blue cotton.', 'Secure Zipper Closure for Safety – Main compartment includes a strong top zipper.', 'Spacious Size – Roomy enough for books.', 'Gift Ready – Perfect for DIY, Valentine’s Day, Mother’s Day, Easter, Halloween, and Christmas.', 'Easy Care – Hand wash cold.'],
  d: 'Our Steel Blue tote for every day.' };
items.CPC['CPCT-512'] = { pt: 'TABLECLOTH', t: 'CPC Sage Green Hand Block Print Rectangle Tablecloth 90x60 Inch', psku: 'CPCT-P', va: { color: 'Dark Sage Green', size: '90x60' },
  bl: ['SIZE - A Sage Green tablecloth, 90x60 inches.', 'CARE - Machine wash cold.'], d: 'A Sage Green tablecloth for the table.' };
items.CPC['CPCPC-77'] = { pt: 'DECORATIVE_PILLOW_COVER', t: 'CPC Sage Hand Block Print Cotton Pillow Cover 18x18 Inch', psku: 'CPCPC-P', va: { color: 'Natural Sage', size: '18x18' },
  bl: ['WHAT YOU GET - One Sage pillow cover, 18x18 inches.', 'EASY CARE - Machine wash cold.'], d: 'A Natural Sage pillow cover.' };

const TYPES = {
  TOTE_BAG: { brand: 'Ridhi', product: 'Tote Bag', colours: 'Indigo = 305', sizes: '15x16' },
  DECORATIVE_PILLOW_COVER: { brand: 'CPC', product: 'Pillow Cover', colours: 'Indigo = 305', sizes: '18x18' },
  APRON: { brand: 'Ridhi', product: 'Apron', colours: 'Indigo = 305', sizes: '28x32' },
  TABLECLOTH: { brand: 'CPC', product: 'Tablecloth', colours: 'Amalfi Blue = 512', sizes: '90x60' },
};
async function page(pt, tab) {
  const C = await setup({ tab: tab || 'new', items });
  C.CPY_SEASON.today = DAY;
  if (pt) {
    const T = TYPES[pt];
    C.getCL().pt = pt;
    Object.assign(C.cwWb(), { method: 'block', brandName: T.brand, product: T.product, material: '100% Cotton', colours: T.colours, sizes: T.sizes, price: '24.99', print: 'Hand Block Print' }); C.cwSync();
    C.getCL().pt = pt;
    C.cnS().comps = [{ asin: 'B0COMPSEA1', brand: 'Other', title: 'Cotton ' + T.product, bullets: ['GREAT FOR EVERY DAY - Ideal for travel, the office, Easter, Halloween and Christmas parties.'], desc: '', attrs: {} }];
    C.getCL().step = 2;
  }
  return C;
}
// every sentence of a text: a use sentence names no season; no out-of-season name anywhere
function seasonBad(C, text) {
  const bad = [];
  (C.fySentences(String(text || '')) || []).forEach(s => {
    const hits = C.cpySeasonHits(s);
    if (C.cpyUseSentence(s) && hits.length) bad.push(`use sentence names ${hits.map(h => h.said).join(', ')}: "${s.trim()}"`);
    hits.filter(h => h.state === 'out').forEach(h => bad.push(`out of season "${h.said}": "${s.trim()}"`));
  });
  return bad;
}
const textOf = g => ({ bullets: g.bullets.filter((b, i) => g.on[i]).map(b => b.text), hl: g.hl.text, desc: g.desc.text });

(async () => {
  console.log('== 1 · uses vs occasions / seasons — tote bag, pillow cover, apron, tablecloth (New listing, rules) ==');
  for (const pt of ['TOTE_BAG', 'DECORATIVE_PILLOW_COVER', 'APRON', 'TABLECLOTH']) {
    const C = await page(pt);
    if (pt !== 'TABLECLOTH') {
      const tw = C.cpyTypeWords(pt, { comps: C.cnS().comps });
      ok(`${pt}: learned uses hold no occasion or season (${tw.uses.join(', ')})`, tw.uses.length && !tw.uses.some(u => C.cpyOccKind(u)), JSON.stringify(tw.uses));
      ok(`${pt}: occasions apart — Christmas (in season) kept, no out-of-season name (${tw.occ.join(', ')})`, tw.occ.includes('Christmas') && !tw.occ.some(o => OUT.test(o)), JSON.stringify(tw.occ));
    }
    await C.cnGenerate();
    const x = textOf(C.cnS().gen);
    const bad = x.bullets.concat([x.desc, x.hl]).flatMap(t => seasonBad(C, t));
    ok(`${pt}: no season word inside a use sentence, no out-of-season name (bullets, description, Item Highlights)`, !bad.length, bad.join(' | '));
    if (pt === 'TOTE_BAG') {
      const use = x.bullets.join(' ').match(/Use it for [^.]+\./);
      console.log(`    tote use sentence: "${use && use[0]}"`);
      ok('the tote\'s use sentence lists uses only; Christmas goes to the occasion line', use && !C.cpySeasonHits(use[0]).length && /Lovely for [^.]*Christmas/.test(x.bullets.join(' ')), x.bullets.join(' | '));
    }
  }

  console.log('== 2 · AI and copied text: the checker; product words and colour names are never seasons ==');
  {
    const C = await page('TOTE_BAG');
    const fx = t => C.cpySeasonFix(t).text;
    ok('"Use it for beach, work, easter, halloween and mother\'s day — or summer and groceries." → uses only',
      fx("Everyday Use: Use it for beach, work, easter, halloween and mother's day — or summer and groceries.") === 'Everyday Use: Use it for beach, work and groceries.', fx("Everyday Use: Use it for beach, work, easter, halloween and mother's day — or summer and groceries."));
    ok('a use sentence loses even an in-season name ("Use it for dining, Easter brunch and Christmas dinners." → "Use it for dining.")', fx('Use it for dining, Easter brunch and Christmas dinners.') === 'Use it for dining.');
    ok('the occasion line keeps in-season names, drops the out-of-season ones ("Lovely for Christmas and birthdays …")', fx('Lovely for Christmas, Easter and birthdays and the days in between.') === 'Lovely for Christmas and birthdays and the days in between.');
    ok('"Perfect for DIY, Valentine’s Day, Mother’s Day, Easter, Halloween, and Christmas." (our tote\'s bullet) → "Perfect for DIY."', fx('Perfect for DIY, Valentine’s Day, Mother’s Day, Easter, Halloween, and Christmas.') === 'Perfect for DIY.', fx('Perfect for DIY, Valentine’s Day, Mother’s Day, Easter, Halloween, and Christmas.'));
    ok('a season that describes the product stays ("The Christmas print …"); "a graceful fall at the corners" is no season', fx('The Christmas print brings cheer.') === 'The Christmas print brings cheer.' && fx('A more graceful fall at the corners.') === 'A more graceful fall at the corners.');
    C.getCL().colour = 'Natural Spring';
    ok('a colour holding a season word ("Natural Spring") is never touched — in a title either', fx('Use it for the Natural Spring look.') === 'Use it for the Natural Spring look.' && C.cpySeasonFix('Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch', { title: true }).text === 'Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch');
    ok('a copied title: "… Shoulder Bag Gifts For Spring, Easter, Summer" → "… Shoulder Bag" (out-of-season names and their "Gifts For")',
      C.cpySeasonFix('Ridhi Indigo Cotton Canvas Tote Bags Reusable Grocery, Beach, Work, Shoulder Bag Gifts For Spring, Easter, Summer', { title: true }).text === 'Ridhi Indigo Cotton Canvas Tote Bags Reusable Grocery, Beach, Work, Shoulder Bag');
    ok('Item Highlights: "… Travel Everyday Use, Thanksgiving Christmas Gift" → "… Travel Everyday Use, Christmas Gift"', fx('Shoulder Totes for Shopping, Work, Travel Everyday Use, Thanksgiving Christmas Gift') === 'Shoulder Totes for Shopping, Work, Travel Everyday Use, Christmas Gift');
    // the AI's options (cnGenerate / Follow the family pick through these)
    const f = C.cpyFacts({ pt: 'TABLECLOTH', product: 'Tablecloth', colour: 'Amalfi Blue', size: '90x60', material: '100% Cotton', brand: 'CPC', textile: true });
    const ctx = { f, voc: C.cpyVocFor('TABLECLOTH'), comps: [] };
    const PB = C.cpyPickBullets([['OCCASIONS: Perfect for dinner parties, Easter brunch and Thanksgiving dinners, so the table always looks dressed for the day.']], ['OCCASIONS: rules.'], ctx);
    ok('a tablecloth\'s AI bullet: the season words go before it is judged', !OUT.test(PB.text[0]) && /dinner parties/.test(PB.text[0]), PB.text[0]);
    const D = C.cpyPick('desc', ['Use it for brunch, Halloween parties and Christmas dinners. Lovely for Christmas and Easter, or wrap it up as a gift.'], 'rules', ctx);
    ok('…and its description: "Use it for brunch." + "Lovely for Christmas, or wrap it up as a gift."', D.text === 'Use it for brunch. Lovely for Christmas, or wrap it up as a gift.', D.text);
  }

  console.log('== 3 · Check rows: what is left is an error ==');
  {
    const C = await page('APRON');
    await C.cnGenerate(); await C.cnUse();
    await click(C, { cw: 'next' });
    Object.assign(C.ffS(), { prefix: 'RAP', exempt: true, fulfil: 'FBA', parentSku: 'RAP-P' }); C.ffChanged(); await wait(10);
    const r = C.ffRows().find(x => !x.parent);
    let chk = C.ffCheck();
    ok('our own apron text: no season error', !chk.errs.some(e => /season/.test(e.msg)), chk.errs.filter(e => /season/.test(e.msg)).map(e => e.msg).join(' | '));
    C.ffS().over[r.key] = Object.assign({}, C.ffS().over[r.key], { bullets: C.ffContent(r).bullets.slice(0, 3).concat(['Fits Most: Perfect for baking, Easter and grilling.']), desc: 'A gift for Halloween parties.' });
    C.ffChanged(); await wait(10);
    chk = C.ffCheck();
    // (5 Dec 2026, no false errors) a warning with its one-click Fix, never blocking
    ok('typed by hand: "Bullet 4: "Easter" — a season in a use sentence" and "The description: "Halloween" — Halloween is out of season" — warnings with Fix',
      chk.warns.some(e => e.col === 'Bullets' && /Bullet \d: "Easter" — a season in a use sentence/.test(e.msg) && e.act && e.act.season) && chk.warns.some(e => e.col === 'Description' && /"Halloween" — Halloween is out of season/.test(e.msg)) && !chk.errs.some(e => /season/.test(e.msg)), chk.warns.filter(e => /season/.test(e.msg)).map(e => e.msg).join(' | '));
  }

  console.log('== 4 · the old colour in a copied title — every product type ==');
  const cases = [
    { sku: 'RTBZ-327', pt: 'TOTE_BAG', brand: 'Ridhi', colours: 'Indigo = 305', sizes: '15x16', want: /^Ridhi Indigo Hand Block Print Cotton Zipper Tote Bag 15x16 Inch$/, old: /Steel/ },
    { sku: 'CPCT-512', pt: 'TABLECLOTH', brand: 'CPC', colours: 'Amalfi Blue = 512', sizes: '90x60', want: /^CPC Amalfi Blue Hand Block Print Rectangle Tablecloth 90x60 Inch$/, old: /Sage|Green/ },
    { sku: 'CPCPC-77', pt: 'DECORATIVE_PILLOW_COVER', brand: 'CPC', colours: 'Indigo = 305', sizes: '18x18', want: /^CPC Indigo Hand Block Print Cotton Pillow Cover 18x18 Inch$/, old: /Sage/ },
  ];
  for (const k of cases) {
    const C = await page(null, 'clone');
    Object.assign(C.cwWb(), { method: 'block', brandName: k.brand }); C.cwSync();
    await C.clClone(k.sku);
    Object.assign(C.cwWb(), { method: 'block', colours: k.colours, sizes: k.sizes }); C.cwSync();
    C.getCL().step = 2;
    await C.clPrepare(); await C.clAiUseAll();
    const L = C.getCL(), t = L.ai.title.text, bl = L.ai.bullets.text.join(' '), d = L.ai.desc.text;
    console.log(`    ${k.pt}: "${items[k.brand === 'CPC' ? 'CPC' : 'SP'][k.sku].t}" (colour attribute "${items[k.brand === 'CPC' ? 'CPC' : 'SP'][k.sku].va.color}") → "${t}"`);
    ok(`${k.pt}: only the new colour in the title`, k.want.test(t), t);
    ok(`${k.pt}: the old colour gone from the bullets and the description too`, !k.old.test(bl) && !k.old.test(d), bl + ' || ' + d);
    // (13 Dec 2026) the ditto: the Copy-from SKU's sentences are never rewritten — each out-of-season name is shown in Check rows with its fix
    const sp = C.cpySeasonProblems({ title: t, bullets: L.ai.bullets.text, desc: d, hl: L.ai.hl ? L.ai.hl.text : '' });
    ok(`${k.pt}: no out-of-season name in the title; any in the copied sentences (the tote names Valentine's Day, Mother's Day, Easter, Halloween) shown in Check rows with its fix — never rewritten`, !OUT.test(t) && (!OUT.test(bl + ' ' + d) || (sp.length > 0 && sp.every(p => p.col !== 'Title'))), sp.map(p => p.msg).join(' | ') || bl);
  }
  {
    // Check rows: another row's colour in a title / a bullet, the copied listing's colour — errors
    const C = await page(null, 'clone');
    Object.assign(C.cwWb(), { method: 'block', brandName: 'Ridhi' }); C.cwSync();
    await C.clClone('RTBZ-327');
    Object.assign(C.cwWb(), { colours: 'Indigo = 305\nRust Orange = 211', sizes: '15x16' }); C.cwSync();
    C.getCL().step = 2;
    await C.clPrepare(); await C.clAiUseAll(); await click(C, { cw: 'next' });
    Object.assign(C.ffS(), { prefix: 'RTB', exempt: true, fulfil: 'FBA', parentSku: 'RTB-P' }); C.ffChanged(); await wait(10);
    const rows = C.ffRows().filter(x => !x.parent);
    let chk = C.ffCheck();
    ok('two colours, each row its own colour in the title: no colour error', rows.length === 2 && rows.every(r => new RegExp(r.colour).test(C.ffContent(r).title)) && !chk.errs.some(e => /another colour/.test(e.msg)), rows.map(r => C.ffContent(r).title).join(' | ') + ' ' + chk.errs.filter(e => /another colour/.test(e.msg)).map(e => e.msg).join(' | '));
    const r = rows.find(x => x.colour === 'Indigo');
    C.ffS().over[r.key] = Object.assign({}, C.ffS().over[r.key], { title: 'Ridhi Indigo Rust Orange Hand Block Print Cotton Zipper Tote Bag 15x16 Inch', bullets: ['Premium Fabric – Hand block printed Steel Blue cotton.'].concat(C.ffContent(r).bullets.slice(1)) });
    C.ffChanged(); await wait(10);
    chk = C.ffCheck();
    const ce = chk.errs.filter(e => /another colour/.test(e.msg)).map(e => e.msg);
    ok('Check rows: the title naming another row\'s colour → error ("never two colours in a title")', ce.some(m => /^The title: "Rust Orange" is another colour \(row RTB211-1516's Rust Orange\) — this row is Indigo; never two colours in a title/.test(m)), ce.join(' | '));
    // (5 Dec 2026, no false errors) only the TITLE's colour is an error; a bullet's: a warning
    const cw = chk.warns.filter(e => /another colour/.test(e.msg)).map(e => e.msg);
    ok('…a bullet with the copied listing\'s colour as its title wrote it ("Steel Blue") → a warning', cw.some(m => /^Bullet 1: "Steel Blue" is another colour \(the copied listing RTBZ-327's Light Steel Blue\)/.test(m)) && !ce.some(m => /^Bullet 1/.test(m)), cw.join(' | '));
    ok('forms of a colour: "Light Steel Blue" → Light Steel Blue, Light Steel, Steel Blue; a single word only after the brand', C.aiColourForms('Light Steel Blue').join('|') === 'Light Steel Blue|Light Steel|Steel Blue'
      && C.aiColourAt('Ridhi Blue Tote Bag', 'Light Steel Blue', { brand: 'Ridhi' }) === 'Blue' && C.aiColourAt('A blue sky tote', 'Light Steel Blue', {}) === '');
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
