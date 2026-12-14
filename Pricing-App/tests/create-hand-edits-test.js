/* Create Listing — THE DOWNLOAD IS NEVER BLOCKED + MY HAND EDITS ALWAYS WIN (14 Dec 2026), every category.
 *   1 the download: every check, error and warning as before, but "Download flat file (.xlsm)" and ".txt" always work — with errors the
 *     button says "Download anyway — N errors" and the file is made (no popup); the errors stay listed
 *   2 Special Features typed "Hand Block Print" / "Hand Block" (not in Amazon's list): written to the file exactly as typed (cells, .txt,
 *     .xlsm), an orange "not in Amazon's list — kept as you typed" note, a warning in Check rows (never an error, never "choose one");
 *     Enter in the searchable dropdown keeps what is typed (a value of the list only by ↑ ↓ or a click)
 *   3 an automatic value changed by hand — Fill for all rows, a size's box, a row's own cell, a row's own text, step 2 — kept after
 *     Prepare (+ Use all), Copy-from again, Check rows, a redraw and a reload of the draft
 *   4 "Undo my edit" puts the automatic value back (each of them); 5 nothing sent to Amazon
 *   node tests/create-hand-edits-test.js */
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[[\]().*+?^$|\\{}]/g, '\\$&');
const asked = [], posts = [];
const ba = async q => { asked.push(JSON.parse(JSON.stringify(q))); return {}; };

(async () => {
  const C = await setup({ tab: 'clone', ba, post: async (...a) => { posts.push(a); return { ok: false }; } });
  const CL0 = C.getCL();
  CL0.step = 2; CL0.src = 'RTC211-6090';
  await C.clClone('RTC211-6090');
  await wait(20);
  // step 2 as the person types it (cwInput)
  const type = (k, v) => C.cwInput({ dataset: { cwIn: k }, value: v, tagName: /colours|sizes/.test(k) ? 'TEXTAREA' : 'INPUT' });
  type('colours', 'Ivory\nSage Green'); type('sizes', '60x90\n60x120'); type('price', '29.99');
  Object.assign(C.cwWb(), { method: 'block', print: 'Hand Block Print' });
  C.cwSync();
  const s = () => C.ffS();
  Object.assign(s(), { fulfil: 'FBA', exempt: false });        // no UPC and not exempt: an error on every child (the download must still work)
  const F = C.getFF();
  F.memo.k = '';
  const tpl = F.tpl[String(C.getCL().pt || "TABLECLOTH").toUpperCase()];
  const col = re => tpl.cols.find(c => re.test(c.name));
  const SF1 = col(/^special_feature\[.*#1\.value$/), SF2 = col(/^special_feature\[.*#2\.value$/), COO = col(/^country_of_origin\[/), STYLE = col(/^style\[.*#1\.value$/);
  const IW = col(/^item_weight\[?.*#1\.value$/), PW = col(/^item_package_weight\[?.*#1\.value$/);
  const kids = () => (F.memo.k = '', F.cmemo.clear(), C.ffRows().filter(r => !r.parent));
  const cell = (r, c) => C.ffCells(r, tpl, C.ffAttrPlain(), C.ffRows()[0] && C.ffRows()[0].parent ? C.ffRows()[0].sku : '')[tpl.cols.indexOf(c)];
  const page = () => { C.getCL().step = 3; C.clDraw(); return C.el('clPane').innerHTML; };
  ok('the template has the columns this test types in (Special Features 1–2, Country of Origin, Style, Item / Package Weight)', !!(SF1 && SF2 && COO && STYLE && IW && PW), [SF1, SF2, COO, STYLE, IW, PW].map(c => c && c.name));
  ok('4 children (Ivory, Sage Green × 60x90, 60x120)', kids().length === 4, kids().map(r => r.sku));

  console.log('== 1 · the download is never blocked ==');
  {
    let h = page();
    const dlBtn = x => (x.match(/<button[^>]*data-ff="dl"[^>]*>[^<]*<\/button>/) || [''])[0], txBtn = x => (x.match(/<button[^>]*data-ff="dltxt"[^>]*>[^<]*<\/button>/) || [''])[0];
    ok('before Check rows: "Download flat file (.xlsm)" and ".txt" both work (never disabled)', />Download flat file \(\.xlsm\)</.test(dlBtn(h)) && !/disabled/.test(dlBtn(h)) && !!txBtn(h) && !/disabled/.test(txBtn(h)), dlBtn(h) + ' ' + txBtn(h));
    const chk = C.ffCheck(), n = chk.errs.length;
    ok('Check rows: the errors as before (no UPC, not exempt — an error on every child)', n >= 4 && chk.errs.some(e => /UPC or GTIN exemption needed/.test(e.msg)), chk.errs.map(e => e.msg).slice(0, 4));
    h = page();
    ok(`with errors: one line on the button "Download anyway — ${n} errors", never disabled; .txt never disabled`, new RegExp(`>Download anyway — ${n} errors</button>`).test(dlBtn(h)) && !/disabled/.test(dlBtn(h)) && !/disabled/.test(txBtn(h)), dlBtn(h) + ' ' + txBtn(h));
    ok('…every error still listed and counted ("✕ N errors")', new RegExp(`data-ff-sum>✕ ${n} errors`).test(h) && /UPC or GTIN exemption needed/.test(strip(h)), strip((h.match(/data-ff-sum>[^<]*/) || [''])[0]));
    const x = await C.ffClick({ dataset: { ff: 'dl' }, disabled: false });
    ok('"Download anyway" (a click) → the .xlsm is made, no popup — "N errors still in it (downloaded anyway)"', !!(x && x.blob && /\.xlsm$/.test(x.name)) && new RegExp(`${n} errors still in it \\(downloaded anyway\\)`).test(F.msg), [x && x.name, F.msg]);
    const t = await C.ffClick({ dataset: { ff: 'dltxt' }, disabled: false });
    ok('".txt" (a click) → the tab-delimited file is made too', !!(t && t.blob && /\.txt$/.test(t.name)), t && t.name);
    ok('…the check is not changed by the download (the same errors)', F.checked && F.checked.errs.length === n);
    s().exempt = true; F.memo.k = '';
  }

  console.log('== 2 · Special Features typed "Hand Block Print" / "Hand Block": written as typed ==');
  const autoSF1 = cell(kids()[0], SF1), autoCOO = cell(kids()[0], COO);
  {
    // the searchable dropdown: typing never picks a value of the list by itself — Enter keeps the text (↑ ↓ or a click picks one)
    // (the list itself is painted only in a browser — headless Chrome: tests/chrome/drive-hand.js)
    const comboOpen = (e, typed) => { try { C.ffComboOpen(e, typed); } catch (x) { /* no popup here */ } };
    const el = { dataset: { ffCombo: SF1.name }, value: 'Ab', defaultValue: autoSF1 };
    comboOpen(el, true);
    ok('typed "Ab": the list shows its matches (Abrasion Resistant, Absorbent …) but none is picked — Enter keeps "Ab"', F.combo && F.combo.items.length >= 2 && F.combo.hi === -1, F.combo && [F.combo.hi, F.combo.items.slice(0, 3)]);
    comboOpen(el, false);
    ok('…opened without typing on a value NOT in the list ("Ab"): nothing is marked — Enter keeps it', F.combo && F.combo.hi === -1, F.combo && F.combo.hi);
    el.value = autoSF1;
    comboOpen(el, false);
    ok('…opened without typing on a value of the list ("' + autoSF1 + '"): that value is marked (↑ ↓ from there)', F.combo && F.combo.hi >= 0 && F.combo.items[F.combo.hi] === autoSF1, F.combo && [F.combo.hi, F.combo.items[F.combo.hi]]);
    el.value = 'Hand Block';
    comboOpen(el, true);
    C.ffComboCommit(el, F.combo.hi >= 0 ? F.combo.items[F.combo.hi] : el.value);         // what Enter does
    ok('"Hand Block" + Enter → kept exactly as typed', s().fills[SF1.name] === 'Hand Block', s().fills[SF1.name]);
    C.ffComboCommit({ dataset: { ffCombo: SF1.name }, value: 'Hand Block Print', defaultValue: 'Hand Block' });   // typed again, the box left
    C.ffComboCommit({ dataset: { ffCombo: SF2.name }, value: 'Hand Block', defaultValue: cell(kids()[0], SF2) });
    ok('Special Features 1 "Hand Block Print", 2 "Hand Block" — kept as typed', s().fills[SF1.name] === 'Hand Block Print' && s().fills[SF2.name] === 'Hand Block');
    ok('…every child\'s cells: exactly as typed (never left out, never "the closest allowed")', kids().every(r => cell(r, SF1) === 'Hand Block Print' && cell(r, SF2) === 'Hand Block'), kids().map(r => cell(r, SF1) + '/' + cell(r, SF2)));
    const txt = C.ffBuildTxt().text;
    const tLines = txt.split('\r\n').filter(l => l.split('\t').includes('Hand Block Print'));
    ok('…the .txt: on every child\'s line, exactly as typed', tLines.length === 4 && tLines.every(l => l.split('\t').includes('Hand Block')), tLines.length);
    const xl = await C.ffBuildXlsx(), files = await C.ffUnzip(xl.bytes);
    const sheets = Object.keys(files).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).map(k => new TextDecoder().decode(files[k]));
    const sst = files['xl/sharedStrings.xml'] ? new TextDecoder().decode(files['xl/sharedStrings.xml']) : '';
    const inX = v => sheets.some(x => x.includes(`>${v}<`)) || sst.includes(`>${v}<`);
    ok('…the .xlsm: "Hand Block Print" and "Hand Block" written in the file', xl.xlsm && inX('Hand Block Print') && inX('Hand Block'));
    const chk = C.ffCheck();
    ok('Check rows: a WARNING "“Hand Block Print” is not in Amazon\'s list … — kept as you typed" (never an error)', chk.warns.some(w => w.col === SF1.name && /^"Hand Block Print" is not in Amazon's list for .+ — kept as you typed$/.test(w.msg)) && chk.warns.some(w => w.col === SF2.name && /^"Hand Block" is not in Amazon's list/.test(w.msg)) && !chk.errs.some(e => e.col === SF1.name || e.col === SF2.name),
      chk.errs.filter(e => /special/.test(e.col)).map(e => e.msg));
    const panel = C.ffFillAllHtml(tpl, C.ffRows());
    const ent = (panel.match(new RegExp(`<label class="ff-fa-i[^"]*" data-ff-fa="${esc(SF1.name)}">[\\s\\S]*?</label>`)) || [''])[0];
    ok('Fill for all rows: only an orange note "“Hand Block Print” is not in Amazon\'s list — kept as you typed" — never red, never "choose one"', /<small class="ff-fa-note ff-fa-kept" data-ff-kept>“Hand Block Print” is not in Amazon's list — kept as you typed<\/small>/.test(ent) && !/is-red|data-ff-odd|choose one/.test(ent), strip(ent));
    ok('…with "Undo my edit"', /data-ff="undofill"[^>]*>Undo my edit<\/button>/.test(ent));
    ok('…and the line on top does not ask for it', !/Special Features/.test(C.ffYouNeed(C.ffRows(), C.ffFillCols(tpl, C.ffRows())).join(',')));
  }

  console.log('== 3 · automatic values changed by hand: kept after Prepare, Copy-from, Check rows, a redraw and a reload ==');
  const r0 = kids().find(r => /60x90/.test(r.size) && /Ivory/.test(r.colour));
  const autoStyle = cell(r0, STYLE);
  let autoTitle = '';
  {
    C.ffComboCommit({ dataset: { ffCombo: COO.name }, value: 'Nepal', defaultValue: autoCOO });
    C.ffInput({ dataset: { ffFz: `${IW.name}|60x90` }, value: '2' });
    C.ffInput({ dataset: { ffFz: `${PW.name}|60x90` }, value: '3.5' });
    C.ffInput({ dataset: { ffCell: r0.key, ffF: 'cell:' + STYLE.name }, value: 'Block Print Boho' });
    F.sel = r0.key;
    autoTitle = C.ffContent(r0).title;
    C.ffInput({ dataset: { ffOver: 'title' }, value: 'My own title for the Ivory 60x90 row' });
    type('material', 'Linen Blend');
    await wait(700);
  }
  const mine = () => {
    const k = kids(), r = k.find(x => x.key === r0.key) || k.find(x => /60x90/.test(x.size) && /Ivory/.test(x.colour));
    return { sf1: cell(r, SF1), sf2: cell(r, SF2), coo: k.every(x => cell(x, COO) === 'Nepal'), iw: cell(r, IW), pw: cell(r, PW), style: cell(r, STYLE), title: C.ffContent(r).title, material: C.cwWb().material, colours: C.cwWb().colours, n: k.length };
  };
  const want = { sf1: 'Hand Block Print', sf2: 'Hand Block', coo: true, iw: '2', pw: '3.5', style: 'Block Print Boho', title: 'My own title for the Ivory 60x90 row', material: 'Linen Blend', colours: 'Ivory\nSage Green', n: 4 };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok('typed: Country of Origin Nepal (was India), Package Weight 3.5 for 60x90 (it follows the Item Weight 2 by itself), Style "Block Print Boho" on one row (its own cell), that row\'s title, Material "Linen Blend" (step 2)', same(mine(), want), mine());
  ok('…the Package Weight typed is not replaced by the Item Weight (2)', mine().pw === '3.5' && cell(kids().find(x => /60x120/.test(x.size)), PW) !== '3.5');
  await C.clPrepare();
  C.clAiUseAll();
  ok('after Prepare + Use all: every hand edit kept', same(mine(), want), mine());
  await C.clClone('RTC211-6090');
  await wait(20);
  ok('after Copy-from again (the same SKU): every hand edit kept — step 2\'s material, colours, sizes and price too', same(mine(), want) && C.cwWb().sizes === '60x90\n60x120' && C.cwWb().price === '29.99', [mine(), C.cwWb().sizes, C.cwWb().price]);
  ok('…said: "Kept as you typed: material, colours, sizes, price"', /Kept as you typed: material, colours, sizes, price/.test(C.getCL().msg), C.getCL().msg);
  C.ffCheck();
  ok('after Check rows: every hand edit kept', same(mine(), want), mine());
  page(); page();
  ok('after a redraw: every hand edit kept', same(mine(), want), mine());
  await C.clDraftSave();
  await C.clDraftLoad();
  F.memo.k = ''; F.cmemo.clear(); F.checked = null;
  ok('after a reload of the draft: every hand edit kept', same(mine(), want) && C.getCL() !== CL0, mine());
  const chk3 = C.ffCheck();
  ok('…Check rows after the reload: the typed Special Features still warnings, not errors', !chk3.errs.some(e => e.col === SF1.name) && chk3.warns.some(w => w.col === SF1.name && /kept as you typed/.test(w.msg)));

  console.log('== 4 · "Undo my edit" puts the automatic value back ==');
  {
    let panel = C.ffFillAllHtml(tpl, C.ffRows());
    ok('Fill for all rows: "Undo my edit" beside each value typed (Special Features 1, 2, Country of Origin) and the sizes typed (Package Weight)', [SF1, SF2, COO].every(c => new RegExp(`data-ff="undofill" data-ff-fills="${esc(c.name)}"`).test(panel)) && new RegExp(`data-ff="undofz" data-ff-c="${esc(PW.name)}"`).test(panel));
    await C.ffClick({ dataset: { ff: 'undofill', ffFills: SF1.name }, disabled: false });
    ok('Special Features 1: Undo → the automatic value again (' + autoSF1 + ')', s().fills[SF1.name] == null && cell(kids()[0], SF1) === autoSF1 && mine().sf2 === 'Hand Block', [cell(kids()[0], SF1), autoSF1]);
    await C.ffClick({ dataset: { ff: 'undofill', ffFills: COO.name }, disabled: false });
    ok('Country of Origin: Undo → India (our default) on every row', kids().every(r => cell(r, COO) === autoCOO) && autoCOO === 'India', autoCOO);
    await C.ffClick({ dataset: { ff: 'undofz', ffC: PW.name }, disabled: false });
    ok('Package Weight: Undo → it follows the Item Weight again (2)', mine().pw === '2', mine().pw);
    panel = C.ffFillAllHtml(tpl, C.ffRows());
    ok('…its "Undo my edit" gone (nothing typed there now)', !new RegExp(`data-ff="undofz" data-ff-c="${esc(PW.name)}"`).test(panel) && !new RegExp(`data-ff="undofill" data-ff-fills="${esc(COO.name)}"`).test(panel));
    F.sel = mine() && kids().find(x => /60x90/.test(x.size) && /Ivory/.test(x.colour)).key;
    let ed = C.ffEditorHtml(C.ffRows());
    ok('the row\'s editor: "Undo my edit" beside its own title and its own Style cell', /Title <span class="muted">\d+ characters<\/span> <button[^>]*data-ff="undoover" data-ff-f="title">Undo my edit<\/button>/.test(ed) || (/data-ff="undoover" data-ff-f="title"/.test(ed) && new RegExp(`data-ff="undoover" data-ff-f="cell:${esc(STYLE.name)}"`).test(ed)), strip(ed).slice(0, 300));
    await C.ffClick({ dataset: { ff: 'undoover', ffF: 'title' }, disabled: false });
    ok('title: Undo → the chosen (automatic) title again', mine().title !== want.title && mine().title === C.ffContent(kids().find(x => x.key === F.sel)).title && !/data-ff="undoover" data-ff-f="title"/.test(C.ffEditorHtml(C.ffRows())), [mine().title, autoTitle]);
    await C.ffClick({ dataset: { ff: 'undoover', ffF: 'cell:' + STYLE.name }, disabled: false });
    ok('Style (the row\'s own cell): Undo → the automatic value again', mine().style === autoStyle, [mine().style, autoStyle]);
    // step 2: the material typed over the copied one
    C.getCL().step = 2;
    const b = C.cwBasicsHtml();
    ok('step 2: "Undo my edit" under Material (typed over the copied "Cotton")', /data-cw="undohand" data-cw-k="material"[^>]*>Undo my edit<\/button>/.test(b) && C.cwWb().handWas.material === 'Cotton', C.cwWb().handWas);
    await C.cwClick({ dataset: { cw: 'undohand', cwK: 'material' }, disabled: false });
    ok('…Undo → Material "Cotton" (the copied value) again; the mark gone', C.cwWb().material === 'Cotton' && !(C.cwWb().hand || {}).material && !/data-cw-k="material"[^>]*>Undo my edit/.test(C.cwBasicsHtml()), C.cwWb().material);
    ok('…a box typed where nothing was filled before (colours): no Undo (nothing automatic to go back to)', !/data-cw="undohand" data-cw-k="colours"/.test(C.cwBasicsHtml()));
  }

  console.log('== 5 · nothing sent ==');
  ok('nothing sent to Amazon at any point (no listing call, no patch, no create)', posts.length === 0 && !asked.some(x => x.lcreate || x.lfix === 'patch' || x.lfix === 'put'), JSON.stringify(asked.map(x => x.lfix || x.lcreate || Object.keys(x)[0])));
  ok('no console error', !C.errors || !C.errors.length, C.errors && C.errors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
