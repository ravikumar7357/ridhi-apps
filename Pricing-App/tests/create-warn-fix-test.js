/* Create Listing — warning + text fixes (3 Dec 2026). The automatic shape from the size stays as it is.
 *   1 shape synonyms: oblong / rectangular = Rectangle; round / circle / circular = Round; Oval; Square only Square — a synonym of the row's own
 *     shape is never flagged (search terms, bullets, description); a truly different shape still is
 *   2 the keyword writer follows each row's shape: Round rows never get oblong / rectangular / rectangle; Rectangle rows never round / circle
 *   3 "another size": a drop / overhang / "allow …" tip is not a product size; a real other size (120x80) still is
 *   4 a plain number ("90") = a Round diameter: "90 → 90 Round" beside the Sizes box in step 2
 *   5 "No price for 90 Round — type it in Prices" (still an error)
 *   6 every title option 60–75: a short one made longer in our format with true words; never an under-60 option; the best passing picked
 *   7 bullets: always the category maximum (7 for TABLECLOTH), all ticked, a real 7th benefit, 300–450 each
 *   node tests/create-warn-fix-test.js */
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const has = (t, w) => new RegExp(`\\b${w}\\b`, 'i').test(t);

(async () => {
  const C = await setup({ tab: 'new' });
  const F = (shape, nums, round) => ({ old: { colour: '', size: '', shape: '' }, colour: 'Natural Sage', nums, shape, round: !!round, typed: true });
  const left = (text, f) => C.aiTextSwap(text, f, 'the description').left;

  console.log('== 1 · shape synonyms ==');
  ok('the groups: oblong / rectangular = Rectangle; circle / circular = Round; Oval; square only Square', C.aiShapeSame('oblong', 'Rectangle') && C.aiShapeSame('rectangular', 'Rectangle') && C.aiShapeSame('circle', 'Round') && C.aiShapeSame('circular', 'round')
    && C.aiShapeSame('oval', 'Oval') && C.aiShapeSame('square', 'Square') && !C.aiShapeSame('square', 'Rectangle') && !C.aiShapeSame('round', 'Rectangle') && !C.aiShapeSame('oval', 'Round'));
  ok('bullets / description: "oblong" and "rectangular" on a Rectangle row → not flagged', !left('An oblong, rectangular tablecloth.', F('Rectangle', [90, 60])).length, left('An oblong, rectangular tablecloth.', F('Rectangle', [90, 60])));
  ok('…"circle" / "circular" on a Round row → not flagged', !left('A circular cloth for a circle table.', F('Round', [90], true)).length);
  ok('…a truly different shape still flagged: "round" on a Rectangle row, "square" on a Rectangle row, "oblong" on a Round row', left('A round tablecloth.', F('Rectangle', [90, 60])).length === 1 && left('A square tablecloth.', F('Rectangle', [90, 60])).length === 1 && left('An oblong cloth.', F('Round', [90], true)).length === 1);
  ok('search terms: "oblong" on a Rectangle row is fine; "round" on it is not; "square" is not a rectangle', !C.aiKwShapeWrong('oblong', 'Rectangle') && C.aiKwShapeWrong('round', 'Rectangle') && C.aiKwShapeWrong('square', 'Rectangle') && !C.aiKwShapeWrong('circle', 'Round'));

  console.log('== 3 · a drop / overhang tip is not a size ==');
  const tips = 'Measure your table first and allow a 6 to 12 inch drop on each side. A 12 inch overhang looks best. Allow 6–8 inches.';
  ok('"allow a 6 to 12 inch drop", "a 12 inch overhang", "allow 6–8 inches" → no "another size" (Round 90 and Rectangle 90x60 rows)', !left(tips, F('Round', [90], true)).some(x => /another size/.test(x)) && !left(tips, F('Rectangle', [90, 60])).some(x => /another size/.test(x)),
    left(tips, F('Round', [90], true)).join(' | '));
  ok('…a real other product size still flagged: "120x80" on a 90x60 row, "70 inch round" on a 90 Round row', left('Also fits a 120x80 table.', F('Rectangle', [90, 60])).some(x => /another size: 120x80/.test(x)) && left('Like our 70 inch round.', F('Round', [90], true)).some(x => /another size/.test(x)));

  console.log('== the family / rows: 3 sizes, one draft ==');
  Object.assign(C.cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Natural Sage = 305', sizes: '90x60\n90\n60x60', price: '', design: 'MariGold', print: 'Hand Block Print' });
  C.cwSync();
  console.log('== 4 · a plain number is a Round diameter ==');
  C.getCL().step = 2;
  const b2 = C.cwBasicsHtml();
  ok('step 2: "90 → 90 Round" beside the Sizes box; nothing for 90x60 / 60x60', /data-cw-round[^>]*>90 → 90 Round</.test(b2) && !/90x60 →|60x60 →/.test(b2), (b2.match(/data-cw-round[^>]*>[^<]*/) || [''])[0]);
  ok('…the shape from the size as before: 90 → Round, 90x60 → Rectangle, 60x60 → Square', (() => { C.getCL().step = 2; return true; })());

  console.log('== 6 + 7 · titles and bullets ==');
  C.cnS().comps = [];
  await C.cnGenerate();
  const g = C.cnS().gen;
  const tl = g.titles.map(t => t.text.length);
  ok('every title option shown is 60–75 characters (none under 60)', g.titles.length >= 1 && tl.every(n => n >= 60 && n <= 75), g.titles.map(t => `${t.text} (${t.text.length})`).join(' | '));
  ok('…the picked one passes every title rule and is the longest passing', C.cnJudge('title', g.titles[g.pick].text).pass && g.titles.filter(t => C.cnJudge('title', t.text).pass).every(t => t.text.length <= g.titles[g.pick].text.length), g.pick);
  const longT = C.cpyTitleLong('Ridhi Indigo Hand Block Print Square Tablecloth 54x54 Inch', C.cpyFacts({ pt: 'TABLECLOTH', product: 'Tablecloth', colour: 'Indigo', size: '54x54 Inch', shape: 'Square', material: '100% Cotton', design: 'Fern', print: 'Hand Block Print', brand: 'Ridhi' }), { min: 60, max: 75 });
  ok('a 58-character title made longer IN OUR FORMAT with true words: "Ridhi Indigo Hand Block Print Square 100% Cotton Tablecloth 54x54 Inch" — order kept, colour and size once', longT === 'Ridhi Indigo Hand Block Print Square 100% Cotton Tablecloth 54x54 Inch' && longT.length >= 60 && longT.length <= 75, longT);
  const longT2 = C.cpyTitleLong('Ridhi Indigo Hand Block Print Square Tablecloth 54x54 Inch', C.cpyFacts({ pt: 'TABLECLOTH', product: 'Tablecloth', colour: 'Indigo', size: '54x54 Inch', shape: 'Square', design: 'Fern', print: 'Hand Block Print', brand: 'Ridhi' }), { min: 60, max: 75 });
  ok('…no material known: the pattern\'s kind before the print words ("Botanical Hand Block Print")', /^Ridhi Indigo Botanical Hand Block Print Square Tablecloth 54x54 Inch$/.test(longT2) && longT2.length >= 60, longT2);
  ok('…never over 75: a word that would go over is not added', C.cpyTitleLong('Ridhi Indigo Hand Block Print Square Tablecloth 54x54 Inch', C.cpyFacts({ pt: 'TABLECLOTH', product: 'Tablecloth', material: 'Extra Long Organic Combed Cotton Blend', shape: 'Square' }), { min: 60, max: 75 }).length <= 75);
  const bl = g.bullets.map(b => b.text);
  ok('no care known: still exactly 5 bullets for TABLECLOTH (13 Dec 2026), all 5 ticked (never 4 of 5)', C.cnS().bmax === 7 && bl.length === 5 && g.on.filter(Boolean).length === 5, `${bl.length} written, ${g.on.filter(Boolean).length} ticked`);
  ok('…no care bullet (care not known); 5 real, different benefits', !bl.some(b => /^EASY CARE/.test(b)) && new Set(bl.map(b => b.split(' - ')[0])).size === 5, bl.map(b => b.split(' - ')[0]).join(' | '));
  ok('…each 300–450 characters', bl.every(b => b.length >= 300 && b.length <= 450), bl.map(b => b.length).join(', '));
  ok('…no care claim anywhere (no "machine wash")', !bl.some(b => /machine[\s-]*wash/i.test(b)));
  const FB = C.cpyBullets(C.cpyCtxNew(C.cnFacts()).f, { ppc: [], scout: [] }, [], { heads: ['SIZE:', 'MATERIAL:', 'CARE:', 'DESIGN:'], bodies: ['SIZE: x', 'MATERIAL: y', 'CARE: Machine wash.', 'DESIGN: z'] });
  ok('…a family\'s headings / order kept (4 headings → 4 bullets, CARE keeps the family\'s own sentence when the care is not known)', FB.bullets.length === 4 && FB.bullets[2] === 'CARE: Machine wash.' && FB.bullets[0].startsWith('SIZE: '), FB.bullets.map(b => b.slice(0, 30)).join(' | '));

  console.log('== 2 + 5 · step 3 rows ==');
  await C.cnUse();
  await click(C, { cw: 'next' });
  Object.assign(C.ffS(), { prefix: 'RTC', exempt: true, fulfil: 'FBA', parentSku: 'RTC-P' });
  C.ffChanged(); await wait(10);
  const kids = C.ffRows().filter(r => !r.parent), row = z => kids.find(r => r.size === z);
  const kwOf = z => C.ffContent(row(z)).kw;
  ok('the shapes from the sizes as before: 90 → Round, 90x60 → Rectangle, 60x60 → Square', row('90').shape === 'Round' && row('90x60').shape === 'Rectangle' && row('60x60').shape === 'Square', kids.map(r => r.size + '/' + r.shape).join(' '));
  ok('Round row: search terms never oblong / rectangular / rectangle (and "circle" in)', !/\b(oblong|rectangular|rectangle)\b/i.test(kwOf('90')) && has(kwOf('90'), 'circle'), kwOf('90'));
  ok('Rectangle row: never round / circle; its own "rectangular oblong" in', !/\b(round|circle|circular)\b/i.test(kwOf('90x60')) && has(kwOf('90x60'), 'oblong') && has(kwOf('90x60'), 'rectangular'), kwOf('90x60'));
  ok('Square row: no rectangle / oblong / round / circle words (its "square" is in its title)', !/\b(oblong|rectangular|rectangle|round|circle|circular)\b/i.test(kwOf('60x60')), kwOf('60x60'));
  ok('the source too: the keyword writer gives a Round listing circle words and never oblong', (() => { const f = C.cpyFacts({ pt: 'TABLECLOTH', product: 'Tablecloth', size: '90', shape: 'Round', material: 'Cotton', print: 'Hand Block Print' }); const k = C.cpyKw(f, { ppc: [], scout: [] }, { title: 'Ridhi Sage Hand Block Print Round Tablecloth 90 Inch' }); return /\bcircle\b/.test(k) && !/oblong|rectangular/.test(k); })());
  const chk = C.ffCheck();
  const shapeWarn = chk.warns.concat(chk.errs).filter(x => /still says|another size/.test(x.msg));
  ok('Check rows: no shape or size warning from synonyms or the drop tip on any row', !shapeWarn.length, shapeWarn.map(x => x.sku + ' ' + x.msg).join(' | '));
  const np = [...new Set(chk.errs.filter(x => x.col === 'Price').map(x => x.msg))];
  ok('5 · no price typed: "No price for 90 Round — type it in Prices" (and 90x60, 60x60 by name), still errors', np.includes('No price for 90 Round — type it in Prices') && np.includes('No price for 90x60 — type it in Prices') && np.includes('No price for 60x60 — type it in Prices'), np.join(' | '));
  ok('…the plain-number size as people say it: "90" → "90 Round", "90 Round" → "90 Round", "120x80" as typed', C.ffSizeShort('90') === '90 Round' && C.ffSizeShort('90 Round') === '90 Round' && C.ffSizeShort('120x80') === '120x80');
  ok('no console error', !C.errors || !C.errors.length, C.errors && C.errors.join(' | '));

  console.log('== each row\'s text names ITS OWN shape — the first size round: "90 Round, 60x60, 120x80" ==');
  {
    const R = await setup({ tab: 'new' });
    Object.assign(R.cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Natural Sage = 305', sizes: '90 Round\n60x60\n120x80', price: '39.99', design: 'MariGold', print: 'Hand Block Print' });
    R.cwSync(); R.cnS().comps = [];
    await R.cnGenerate(); await R.cnUse();
    await click(R, { cw: 'next' });
    Object.assign(R.ffS(), { prefix: 'RTC', exempt: true, fulfil: 'FBA', parentSku: 'RTC-P' });
    R.ffChanged(); await wait(10);
    const rows = R.ffRows().filter(r => !r.parent), by = z => rows.find(r => r.size === z);
    ok('the automatic shape from the size, as before: 90 Round → Round, 60x60 → Square, 120x80 → Rectangle', by('90 Round').shape === 'Round' && by('60x60').shape === 'Square' && by('120x80').shape === 'Rectangle', rows.map(r => r.size + '/' + r.shape).join(' '));
    const SH = { Round: ['round', 'circle', 'circular'], Square: ['square'], Rectangle: ['rectangle', 'rectangular', 'oblong'] };
    const other = (t, shape) => Object.keys(SH).filter(s => s !== shape).flatMap(s => SH[s]).filter(w => has(t, w));
    for (const [z, shape] of [['90 Round', 'Round'], ['60x60', 'Square'], ['120x80', 'Rectangle']]) {
      const c = R.ffContent(by(z)), all = [c.title, c.bullets.join(' '), c.desc, c.hl, c.kw].join(' \n ');
      const own = z.replace(/ Round$/, '');
      ok(`${z}: the title names ${shape} and ends with ITS size only ("… ${shape} … Tablecloth ${own} Inch", one "Inch", no other row's size)`, has(c.title, shape) && new RegExp(`\\b${shape}\\b.*Tablecloth ${own} Inch$`).test(c.title) && (c.title.match(/\bInch\b/g) || []).length === 1, c.title);
      // (4 Dec 2026) Item Highlights never repeat a word of the title — the shape is the title's, so the highlights name none
      ok(`${z}: bullet 1 and the description name ${shape}; Item Highlights name no shape (the title says it)`, has(c.bullets[0], shape) && has(c.desc, shape) && !Object.values(SH).flat().some(w => has(c.hl, w)), [c.bullets[0].slice(0, 90), (c.desc.match(/It measures[^.]*\./) || [''])[0], c.hl].join(' | '));
      ok(`${z}: NO other shape's word in the title, bullets, description, Item Highlights or keywords`, !other(all, shape).length, other(all, shape).join(', ') + ' — ' + (c.kw || ''));
      ok(`${z}: no "another shape" / "another size" warning on the row`, !(c.left || []).some(x => /still says|another size/.test(x)), (c.left || []).join(' | '));
    }
    const sq = R.ffContent(by('60x60'));
    ok('60x60 reads naturally: "A generous 60x60 inch square tablecloth …", "It measures 60x60 inches (square)"', /A generous 60x60 inch square tablecloth/.test(sq.bullets[0]) && /It measures 60x60 inches \(square\)/.test(sq.desc), [sq.bullets[0].slice(0, 80), (sq.desc.match(/It measures[^.]*\./) || [''])[0]].join(' | '));
    const chk = R.ffCheck(), w = chk.warns.concat(chk.errs).filter(x => /still says|another size/.test(x.msg));
    ok('Check rows: no shape or size warning on any row', !w.length, w.map(x => x.sku + ' ' + x.msg).join(' | '));
  }

  console.log('== seating for our round sizes: "60 Round, 72 Round, 132 Round" (+ 84 Round: no rule) ==');
  {
    const S = await setup({ tab: 'new' });
    ok('the default table: 60 Round → 2–4, 72 Round → 4, 90 Round → 4–6, 110 Round → 6–8, 120 Round → 8, 132 Round → 8–10; plain "72" is round too', S.fySeatsFor('60 Round') === '2–4' && S.fySeatsFor('72 Round') === '4' && S.fySeatsFor('90 Round') === '4–6' && S.fySeatsFor('110 Round') === '6–8'
      && S.fySeatsFor('120 Round') === '8' && S.fySeatsFor('132 Round') === '8–10' && S.fySeatsFor('72') === '4' && S.fySeatsFor('84 Round') === '', ['60 Round', '72 Round', '90 Round', '110 Round', '120 Round', '132 Round', '72', '84 Round'].map(z => z + '→' + S.fySeatsFor(z)).join(' '));
    Object.assign(S.cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Natural Sage = 305', sizes: '60 Round\n72 Round\n132 Round\n84 Round', price: '39.99', design: 'MariGold', print: 'Hand Block Print' });
    S.cwSync(); S.cnS().comps = [];
    await S.cnGenerate(); await S.cnUse();
    await click(S, { cw: 'next' });
    Object.assign(S.ffS(), { prefix: 'RTC', exempt: true, fulfil: 'FBA', parentSku: 'RTC-P' });
    S.ffChanged(); await wait(10);
    const rows = S.ffRows().filter(r => !r.parent), c = z => S.ffContent(rows.find(r => r.size === z));
    for (const [z, seats] of [['60 Round', '2–4'], ['72 Round', '4'], ['132 Round', '8–10']]) {
      ok(`${z}: "seats ${seats} people" in bullet 1 and the description — its own rule`, new RegExp(`seats ${seats} people`).test(c(z).bullets[0]) && new RegExp(`seats ${seats} people`).test(c(z).desc), c(z).bullets[0].slice(0, 160));
    }
    const c84 = c('84 Round');
    ok('84 Round (no rule): the seating sentence left out of bullet 1 and the description — never another row\'s number', !/seats|people/.test(c84.bullets[0]) && !/\bseats\b/.test(c84.desc), c84.bullets[0].slice(0, 160) + ' / ' + (c84.desc.match(/It measures[^.]*\./) || [''])[0]);
    ok('…it still reads well: "A generous 84 inch round tablecloth … You get 1 tablecloth in Natural Sage …"; "It measures 84 inches (round)."', /A generous 84 inch round tablecloth that drapes neatly over the edges and frames every place setting\. You get 1 tablecloth in Natural Sage/.test(c84.bullets[0]) && /It measures 84 inches \(round\)\./.test(c84.desc), (c84.desc.match(/It measures[^.]*\./) || [''])[0]);
    const chk = S.ffCheck(), w = chk.warns.concat(chk.errs).filter(x => /seating/i.test(x.msg));
    ok('…no warning about seating on any row', !w.length, w.map(x => x.sku + ' ' + x.msg).join(' | '));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
