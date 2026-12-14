/* Create Listing — child SKUs MADE BY THEMSELVES again (the team, 2 Dec 2026): {PREFIX}-{COLOR_CODE}-{SMALL}{BIG}
 *   PREFIX: one box, by brand + product (Ridhi tablecloth RTC, CPC CPC), changeable · COLOR_CODE: "Amber Gold = 305" → 305; none → red
 *   size: smaller number first, no x (140x60 → 60140); round: the Round sizes code (90 Round → 6R) · the parent SKU only asked, never inside
 *   a child's · a typed SKU wins for its row, the others "auto" · duplicates checked · the text keeps the size as written
 *   node tests/create-sku-auto-test.js */
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });

(async () => {
  const C = await setup({ tab: 'new' });
  Object.assign(C.cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Amber Gold = 305\nIndigo = 306', sizes: '140x60\n120x80\n60x60\n90 Round\n120 Round', price: '39.99', design: 'Marigold' });
  C.cwSync(); await C.cnGenerate(); await C.cnUse();
  await click(C, { cw: 'next' });
  ok('step 3', C.getCL().step === 3, C.getCL().step);
  const s = C.ffS();
  Object.assign(s, { exempt: true, fulfil: 'FBA' }); C.ffChanged(); await wait(5);
  const rows = () => C.ffRows(), kids = () => rows().filter(r => !r.parent), par = () => rows().find(r => r.parent);
  const sku = (colour, size) => (kids().find(r => r.colour === colour && r.size === size) || {}).sku;
  const html = () => (C.clDraw(), C.el('clPane').innerHTML);

  console.log('== the prefix: by brand + product, one box ==');
  ok('Ridhi tablecloth → RTC', C.ffPrefixDef() === 'RTC' && C.ffPrefixOf() === 'RTC', C.ffPrefixDef());
  ok('…shown in the Prefix box, changeable', /data-ff-in="prefix" value="RTC"/.test(html()));
  {
    const L = C.getCL(), b = L.brand; L.brand = 'CPC';
    ok('CPC → CPC', C.ffPrefixDef() === 'CPC', C.ffPrefixDef());
    L.brand = b;
  }

  console.log('== {PREFIX}-{COLOR_CODE}-{SMALL}{BIG} ==');
  ok('RTC + "Amber Gold = 305" + 140x60 → RTC305-60140', sku('Amber Gold', '140x60') === 'RTC305-60140', sku('Amber Gold', '140x60'));
  ok('120x80 → RTC305-80120 · 60x60 → RTC305-6060 (smaller number first, no x)', sku('Amber Gold', '120x80') === 'RTC305-80120' && sku('Amber Gold', '60x60') === 'RTC305-6060', [sku('Amber Gold', '120x80'), sku('Amber Gold', '60x60')]);
  ok('round: 90 Round → RTC305-6R, 120 Round → RTC305-120 (the Round sizes codes)', sku('Amber Gold', '90 Round') === 'RTC305-6R' && sku('Amber Gold', '120 Round') === 'RTC305-120', [sku('Amber Gold', '90 Round'), sku('Amber Gold', '120 Round')]);
  ok('the second colour its own code: RTC306-60140', sku('Indigo', '140x60') === 'RTC306-60140');
  ok('every child marked "auto"', kids().every(r => r.auto));
  let h = html();
  ok('…"auto" next to each in the rows table and in the SKUs list', (h.match(/class="muted ff-auto">auto</g) || []).length >= 10, (h.match(/class="muted ff-auto">auto</g) || []).length);
  C.ffInput({ dataset: { ffIn: 'round' }, value: '90=9R', type: 'text' });
  ok('the Round sizes box changed (90=9R) → RTC305-9R', sku('Amber Gold', '90 Round') === 'RTC305-9R', sku('Amber Gold', '90 Round'));
  C.ffInput({ dataset: { ffIn: 'round' }, value: '', type: 'text' });
  C.ffInput({ dataset: { ffIn: 'prefix' }, value: 'RTX', type: 'text' });
  ok('the Prefix changed (RTX) → RTX305-60140', sku('Amber Gold', '140x60') === 'RTX305-60140', sku('Amber Gold', '140x60'));
  C.ffInput({ dataset: { ffIn: 'prefix' }, value: '', type: 'text' });
  ok('…emptied → the default again (RTC)', sku('Amber Gold', '140x60') === 'RTC305-60140');

  console.log('== the parent SKU: only asked, never inside a child\'s ==');
  ok('nothing typed → the parent has none (asked), never "-P"', par().sku === '' && C.ffCheck().errs.some(e => e.key === 'parent' && /^No parent SKU/.test(e.msg)));
  C.ffInput({ dataset: { ffIn: 'parentSku' }, value: 'RTC-ALL', type: 'text' });
  ok('typed "RTC-ALL" → the parent row exactly', par().sku === 'RTC-ALL');
  ok('…"RTC-ALL" never appears in a child SKU (nor "-P")', kids().every(r => !r.sku.includes('RTC-ALL') && !/-P$/.test(r.sku)) && sku('Amber Gold', '140x60') === 'RTC305-60140', kids().map(r => r.sku).join(' '));
  ok('…it is the children\'s parent in the file', (() => { const tpl = C.getFF().tpl.TABLECLOTH, j = tpl.cols.findIndex(c => /^child_parent_sku_relationship.*parent_sku$/.test(c.name)); return kids().every(r => C.ffCells(r, tpl, {}, par().sku)[j] === 'RTC-ALL'); })());

  console.log('== a typed SKU wins for its row; the others stay automatic ==');
  C.ffInput({ dataset: { ffCell: kids()[1].key, ffF: 'sku' }, value: 'MY-OWN-1' });
  ok('typed in the row → that row uses it, not "auto"; the others automatic', kids()[1].sku === 'MY-OWN-1' && !kids()[1].auto && kids().filter((r, i) => i !== 1).every(r => r.auto), kids().map(r => r.sku + (r.auto ? '*' : '')).join(' '));
  C.ffInput({ dataset: { ffIn: 'skus' }, value: 'PASTE-1\n\nPASTE-3', type: 'textarea' });
  ok('a pasted list → its rows; an empty line → that row automatic', kids()[0].sku === 'PASTE-1' && kids()[1].sku === sku('Amber Gold', '120x80') && kids()[1].auto && kids()[2].sku === 'PASTE-3', kids().slice(0, 3).map(r => r.sku));
  C.ffInput({ dataset: { ffIn: 'skus' }, value: '', type: 'textarea' });
  ok('emptied → all automatic again', kids().every(r => r.auto));

  console.log('== every SKU checked: duplicates in the file, our SKUs (both brands) ==');
  Object.assign(C.cwWb(), { colours: 'Amber Gold = 305\nIndigo = 305' }); C.cwSync(); C.getFF().memo.k = '';
  let chk = C.ffCheck();
  ok('two colours with the same code → the same SKUs: red, "in the file more than once"', kids().filter(r => r.dup).length === 10 && chk.errs.some(e => /RTC305-60140 is in the file more than once/.test(e.msg)), kids().filter(r => r.dup).length);
  Object.assign(C.cwWb(), { colours: 'Amber Gold = 305\nIndigo = 306' }); C.cwSync(); C.getFF().memo.k = '';
  C.ffInput({ dataset: { ffCell: kids()[0].key, ffF: 'sku' }, value: 'CPC043-6R' });
  chk = C.ffCheck();
  ok('a SKU we already have (CPC043-6R, the other brand) → "already a listing of ours"', kids()[0].taken && chk.errs.some(e => /CPC043-6R is already a listing of ours/.test(e.msg)), chk.errs.filter(e => e.col === 'SKU').map(e => e.msg).join(' | '));
  C.ffInput({ dataset: { ffCell: kids()[0].key, ffF: 'sku' }, value: '' });
  ok('…cleared → automatic again, nothing red', kids()[0].auto && !kids().some(r => r.dup || r.taken));

  console.log('== a colour without its code → red ==');
  Object.assign(C.cwWb(), { colours: 'Amber Gold = 305\nRustic Brown' }); C.cwSync(); C.getFF().memo.k = '';
  const rb = kids().filter(r => r.colour === 'Rustic Brown');
  ok('Rustic Brown (no "= code"): no SKU made, marked', rb.length === 5 && rb.every(r => r.sku === '' && r.noCode && !r.auto) && kids().filter(r => r.colour === 'Amber Gold').every(r => r.auto && r.sku), rb.map(r => r.sku));
  chk = C.ffCheck();
  ok('…Check rows: red "Rustic Brown: add the colour code (e.g. Rustic Brown = 305)"', chk.errs.filter(e => /^Rustic Brown: add the colour code \(e\.g\. Rustic Brown = 305\)/.test(e.msg)).length === 5, chk.errs.filter(e => e.col === 'SKU').map(e => e.msg)[0]);
  h = html();
  ok('…red in the rows table and in the SKUs list', /class="ff-skuc ff-bad" title="Rustic Brown: add the colour code \(e\.g\. Rustic Brown = 305\)"/.test(h) && /<span class="err">Rustic Brown: add the colour code \(e\.g\. Rustic Brown = 305\)<\/span>/.test(h));
  C.getCL().step = 2;
  h = html();
  ok('…and in Step 2 under Colours: "add the colour code (e.g. Rustic Brown = 305)"', /data-cw-codemiss[^>]*>add the colour code \(e\.g\. Rustic Brown = 305\)/.test(h), (h.match(/data-cw-codemiss[^>]*>[^<]*/) || [])[0]);
  C.getCL().step = 3;
  C.ffInput({ dataset: { ffCell: rb[0].key, ffF: 'sku' }, value: 'RB-TYPED' });
  ok('…a SKU typed for such a row is used (no longer red)', kids().find(r => r.key === rb[0].key).sku === 'RB-TYPED' && !kids().find(r => r.key === rb[0].key).noCode);
  C.ffInput({ dataset: { ffIn: 'skus' }, value: '', type: 'textarea' });          // the typed one out again
  Object.assign(C.cwWb(), { colours: 'Amber Gold = 305\nRustic Brown = 040' }); C.cwSync(); C.getFF().memo.k = '';
  ok('code added (Rustic Brown = 040) → RTC040-60140', sku('Rustic Brown', '140x60') === 'RTC040-60140' && !kids().some(r => r.noCode), sku('Rustic Brown', '140x60'));

  console.log('== only the SKU: the text keeps the size as written ==');
  const r140 = kids().find(r => r.colour === 'Amber Gold' && r.size === '140x60');
  const t = C.ffContent(r140).title;
  ok('the 140x60 row\'s title says 140x60 (never 60140 / 60x140)', /140x60/.test(t) && !/60140|60x140/.test(t), t);
  ok('…its Size column "140x60 Inch"', (() => { const tpl = C.getFF().tpl.TABLECLOTH, j = tpl.cols.findIndex(c => C.ffConcept(c.name).k === 'size'); return C.ffCells(r140, tpl, {}, par().sku)[j] === '140x60 Inch'; })());

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
