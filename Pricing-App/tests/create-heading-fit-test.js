/* Create Listing — headings that name a FEATURE, every product type (5 Dec 2026, listing-copy.js cpyHeadsFit / cpyFeatFacts):
 *   a learned heading naming a part or feature (pockets, zipper, lining, set / pack, handles, strap, closure, ruffle, tassel, insert …) only
 *   when this product has that fact (step 2's facts / attributes / Reference ASIN / the copied SKU); else the next most used heading at that
 *   position that fits, else our neutral heading in the same style. "… Set" only for a set, a single-item heading never for a set. The text:
 *   the same rule (an AI option naming a feature we do not have fails; Check rows warns).
 *   node tests/create-heading-fit-test.js */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });

/* ----- our tote bags: two heading styles (as our real Ridhi totes: one names a set and a pocket, the other neither) ----- */
const BODY = ' A roomy tote for the market, books and the gym; reusable and light.';
const A = ['Durability:', 'Tote Bags Set of 2:', 'Secure Zipper Closure:', 'USES:', 'Outside Pocket:'];
const B = ['Multipurpose Tote Bags:', 'Size and Durability:', 'Excellent Design:', 'Materials:', 'Versatile:'];
const items = { SP: {}, CPC: {} };
['Indigo', 'Mustard', 'Sage', 'Rose'].forEach((c, i) => { items.SP[`RTA0${i}`] = { pt: 'TOTE_BAG', t: `Ridhi ${c} Hand Block Print Cotton Tote Bag 15x16 Inch`, va: { color: c }, bl: A.map(h => h + BODY), upd: 100 + i }; });
['Teal', 'Rust', 'Navy'].forEach((c, i) => { items.SP[`RTB0${i}`] = { pt: 'TOTE_BAG', t: `Ridhi ${c} Hand Block Print Cotton Tote Bag 15x16 Inch`, va: { color: c }, bl: B.map(h => h + BODY), upd: 200 + i }; });
// our napkins: most write a set heading, two a single-item one
const NA = ['SET OF 4 NAPKINS -', 'SOFT COTTON -', 'EASY CARE -'], NB = ['ONE NAPKIN -', 'SOFT COTTON -', 'EASY CARE -'];
for (let i = 1; i <= 3; i++) items.CPC[`CPCN0${i}`] = { pt: 'CLOTH_NAPKIN', t: 'CPC Sage Hand Block Print Cotton Cloth Napkins 20x20 Inch Set of 4', va: { color: 'Sage', number_of_items: '4' }, bl: NA.map(h => `${h} soft cotton napkins for every day and dinner parties.`) };
for (let i = 4; i <= 5; i++) items.CPC[`CPCN0${i}`] = { pt: 'CLOTH_NAPKIN', t: 'CPC Sage Hand Block Print Cotton Cloth Napkin 20x20 Inch', va: { color: 'Sage', number_of_items: '1' }, bl: NB.map(h => `${h} a soft cotton napkin for every day and dinner parties.`) };

/* ----- the TOTE_BAG template: Closure Type and Number of Pockets (step 2 offers them as the type's facts) ----- */
const MK = '[marketplace_id=ATVPDKIKX0DER]';
const CLOSURE = `closure${MK}#1.type[language_tag=en_US]#1.value`, POCKETS = `number_of_pockets${MK}#1.value`;
const TOTE_TPL = () => new Uint8Array(tablecloth2({ pt: 'TOTE_BAG', brands: ['Ridhi'], addCols: [['', 'Closure Type', CLOSURE, ''], ['', 'Number of Pockets', POCKETS, '']], valid: { [CLOSURE]: ['Button', 'Snap', 'Zipper'] } }));
async function tote(o) {
  o = o || {};
  const C = await setup({ tab: 'new', items });
  await C.ffTemplateUpload(file('TOTE_BAG.xlsm', TOTE_TPL()));
  Object.assign(C.cwWb(), { brandName: 'Ridhi', product: o.product || 'Tote Bag', material: '100% Cotton', colours: 'Indigo = 305', sizes: '15x16', price: '24.99', print: 'Hand Block Print', pack: o.pack || '' }); C.cwSync();
  C.getCL().pt = 'TOTE_BAG';
  if (o.zipper) C.ffS().fills[CLOSURE] = 'Zipper';
  if (o.pockets) C.ffS().fills[POCKETS] = String(o.pockets);
  C.cnS().comps = [];
  C.getCL().step = 2;
  return C;
}
const heads = (C, bl) => bl.map(b => (C.fyHead(b) || { raw: '' }).raw);
const report = (name, fm) => console.log(`    ${name}\n      learned: ${fm.learnedHeads.join(' | ')}\n      final:   ${fm.heads.join(' | ')}${(fm.fit || []).map(x => `\n      · bullet ${x.i + 1}: "${x.was}" → "${x.now}" (${x.why}; ${x.how})`).join('')}`);

(async () => {
  console.log('== 1 · a single tote bag, no pockets typed ==');
  {
    const C = await tote();
    const fm = C.cpyFmtFor({ pt: 'TOTE_BAG' });
    report('single tote, no facts', fm);
    ok('learned (the majority, 4 of 7): Durability · Tote Bags Set of 2 · Secure Zipper Closure · USES · Outside Pocket', fm.learnedHeads.join('|') === A.join('|'), fm.learnedHeads.join(' | '));
    ok('final: no "Set", no "Pocket", no "Zipper" — the next most used at each position: Size and Durability · Excellent Design · Versatile',
      fm.heads.join('|') === ['Durability:', 'Size and Durability:', 'Excellent Design:', 'USES:', 'Versatile:'].join('|') && !fm.heads.some(h => /set|pocket|zip/i.test(h)), fm.heads.join(' | '));
    ok('each replacement says why: "a set heading — this is a single item", "no pocket in this product\'s facts"', fm.fit.some(x => x.i === 1 && /single item/.test(x.why)) && fm.fit.some(x => x.i === 4 && /no pocket/.test(x.why)) && fm.fit.some(x => x.i === 2 && /no zipper, closure/.test(x.why)), JSON.stringify(fm.fit));
    await C.cnGenerate();
    const g = C.cnS().gen, bl = g.bullets.filter((b, i) => g.on[i]).map(b => b.text);
    ok('the written bullets carry the final headings, and no bullet names pockets, a zipper or a set', heads(C, bl).join('|') === fm.heads.join('|') && !bl.some(b => /pocket|zip|\bset of\b/i.test(b)), bl.join(' || '));
    C.clDraw();
    const h = strip(C.el('clPane').innerHTML);
    ok('the style card shows what took a heading\'s place and why', /Versatile: used by 3 of 7 instead of "Outside Pocket:" — no pocket in this product's facts; the next most used at bullet 5 \(3 of 7\)/.test(h), (h.match(/Heading style[^]{0,900}/) || [''])[0]);
    // the text follows the same rule: an AI option naming a feature we do not have is not used
    const ctx = { f: C.cpyFacts({ pt: 'TOTE_BAG', product: 'Tote Bag', colour: 'Indigo', size: '15x16', material: '100% Cotton', brand: 'Ridhi', textile: true }), voc: C.cpyVocFor('TOTE_BAG'), comps: [] };
    const fails = C.cpyCheck('bullets', ['Versatile: An outside pocket keeps your phone close, and the zipper keeps everything in.'], ctx);
    ok('an AI bullet naming "pocket" and "zipper" fails our checks (our rules\' bullet is used)', fails.some(x => /names pocket, zipper — not a fact of this product/.test(x)), JSON.stringify(fails));
    await C.cnUse(); await click(C, { cw: 'next' });
    Object.assign(C.ffS(), { prefix: 'RTB', exempt: true, fulfil: 'FBA', parentSku: 'RTB-P' }); C.ffChanged(); await wait(10);
    const r = C.ffRows().find(x => !x.parent);
    C.ffS().over[r.key] = Object.assign({}, C.ffS().over[r.key], { bullets: C.ffContent(r).bullets.slice(0, 4).concat(['Versatile: An inner zip pocket for keys.']) });
    C.ffChanged(); await wait(10);
    const w = C.ffCheck().warns.filter(x => /not a fact of this product/.test(x.msg)).map(x => x.msg);
    ok('typed by hand: Check rows warns "Bullet 5 names pocket, zip — not a fact of this product"', w.some(m => /^Bullet 5 names pocket, zip — not a fact of this product/.test(m)), w.join(' | '));
  }

  console.log('== 2 · a zipper tote bag with pockets typed in step 2 ==');
  {
    const C = await tote({ zipper: true, pockets: 2 });
    C.clDraw();
    ok('step 2 offers the template\'s Closure Type and Number of Pockets as the type\'s facts', /Closure Type/.test(strip(C.el('clPane').innerHTML)) && /Number of Pockets/.test(strip(C.el('clPane').innerHTML)));
    const fm = C.cpyFmtFor({ pt: 'TOTE_BAG' });
    report('zipper + 2 pockets typed, one bag', fm);
    ok('keeps "Secure Zipper Closure:" and "Outside Pocket:"; the set heading still goes (one bag)', fm.heads[2] === 'Secure Zipper Closure:' && fm.heads[4] === 'Outside Pocket:' && fm.heads[1] === 'Size and Durability:', fm.heads.join(' | '));
    await C.cnGenerate();
    const g = C.cnS().gen, bl = g.bullets.filter((b, i) => g.on[i]).map(b => b.text);
    ok('…its bullets say the facts: "It closes with a zipper closure.", "2 pockets keep small things in easy reach."', /It closes with a zipper closure\./.test(bl.join(' ')) && /2 pockets keep small things in easy reach\./.test(bl.join(' ')), bl.join(' || '));
    const S = await tote({ zipper: true, pockets: 2, pack: 'Set of 2' });
    const fs2 = S.cpyFmtFor({ pt: 'TOTE_BAG' });
    report('zipper + pockets, a set of 2', fs2);
    ok('a set of 2: the learned headings all kept (5 of 5)', fs2.heads.join('|') === A.join('|') && !fs2.fit.length, fs2.heads.join(' | '));
    // the copied SKU's own text is a fact too (Existing listing): copying a zipper tote keeps its zipper heading
    const K = await setup({ tab: 'clone', items });
    await K.ffTemplateUpload(file('TOTE_BAG.xlsm', TOTE_TPL()));
    Object.assign(K.cwWb(), { brandName: 'Ridhi' }); K.cwSync();
    await K.clClone('RTA00');
    Object.assign(K.cwWb(), { colours: 'Teal = 410', sizes: '15x16' }); K.cwSync();
    const fk = K.cpyFmtFor({ pt: 'TOTE_BAG' });
    ok('Existing listing: the copied SKU names a zipper and a pocket → both kept', fk.heads.includes('Secure Zipper Closure:') && fk.heads.includes('Outside Pocket:'), fk.heads.join(' | '));
  }

  console.log('== 3 · napkins: a set of 4 keeps its set heading; a single napkin never gets it ==');
  {
    const page = async pack => {
      const C = await setup({ tab: 'new', items });
      await C.ffTemplateUpload(file('CLOTH_NAPKIN.xlsm', new Uint8Array(tablecloth2({ pt: 'CLOTH_NAPKIN' }))));
      Object.assign(C.cwWb(), { brandName: 'CPC', product: 'Cloth Napkins', material: '100% Cotton', colours: 'Sage = 410', sizes: '20x20', price: '19.99', print: 'Hand Block Print', pack }); C.cwSync();
      C.getCL().pt = 'CLOTH_NAPKIN';
      return C;
    };
    const C = await page('Set of 4'), fm = C.cpyFmtFor({ pt: 'CLOTH_NAPKIN' });
    report('napkins, set of 4', fm);
    ok('a set of 4: "SET OF 4 NAPKINS -" kept (a table linen: exactly 5 headings since 13 Dec 2026, ours added in the same style)', fm.heads[0] === 'SET OF 4 NAPKINS -' && fm.heads.length === 5 && !fm.fit.length, fm.heads.join(' | '));
    const D = await page(''), fd = D.cpyFmtFor({ pt: 'CLOTH_NAPKIN' });
    ok('no pack typed: our napkins are sets of 4 (category profile, 3 of 5) → the set heading kept', fd.heads[0] === 'SET OF 4 NAPKINS -', fd.heads.join(' | '));
    const S = await page('1'), fs1 = S.cpyFmtFor({ pt: 'CLOTH_NAPKIN' });
    report('a single napkin (pack 1)', fs1);
    ok('a single napkin: the set heading → "ONE NAPKIN -" (the next most used at bullet 1)', fs1.heads[0] === 'ONE NAPKIN -' && /single item/.test(fs1.fit[0].why), fs1.heads.join(' | '));
    ok('and a single-item heading never for a set', C.cpyHeadMisfit('ONE NAPKIN -', C.cpyFeatFacts({ pt: 'CLOTH_NAPKIN', pack: 'Set of 4' })) === 'a single-item heading — this is a set of 4');
    ok('"Set the table", "One of a kind" are not set / single headings', !C.cpyHeadMisfit('SET THE TABLE -', { has: new Set(), n: 1 }) && !C.cpyHeadMisfit('ONE OF A KIND -', { has: new Set(), n: 4 }));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
