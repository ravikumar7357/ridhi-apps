// node drive-bk.js <Pricing-App dir> <out dir> — Colour + size blocks on the real page (built index.html) in headless Chrome:
// A · New listing: All combinations → Pick sizes per colour, ONE colour per block (12 Dec 2026: Block N = the Nth colour; clicks: switch,
//     + Add block, size chips, a colour typed at the top → its own block, ✕, open/close) → step 3 rows, Starting SKU, Check rows, the file's rows. B · Existing listing (a family in the cache: Black 60x60 + 60x90):
//     the family read only, skipped pairs in All combinations and in blocks. Starts its own server + Chrome, stops both. Prints page errors.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), http = require('http');
const APP = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]), H = __dirname;
fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';   // CHROME=<path> to use another
const sleep = ms => new Promise(r => setTimeout(r, ms));
const get = u => new Promise((res, rej) => http.get(u, r => { let b = ''; r.on('data', d => (b += d)); r.on('end', () => res(b)); }).on('error', rej));
const procs = [];
const stopAll = () => procs.forEach(p => { try { p.kill(); } catch (e) { /* gone */ } });
process.on('exit', stopAll);
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 700) : '')); } };
(async () => {
  const srv = spawn(process.execPath, [path.join(H, 'serve-bk.js'), path.join(APP, 'public')], { stdio: 'ignore' }); procs.push(srv);
  const prof = path.join(H, 'prof-bk'); fs.rmSync(prof, { recursive: true, force: true });
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9334', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1366,900', 'about:blank'], { stdio: 'ignore' }); procs.push(chrome);
  let target;
  for (let i = 0; i < 80 && !target; i++) { await sleep(150); try { target = JSON.parse(await get('http://127.0.0.1:9334/json/list')).find(t => t.type === 'page'); } catch (e) { /* not up yet */ } }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const wait = new Map(), errs = [];
  ws.addEventListener('message', m => {
    const x = JSON.parse(m.data);
    if (x.id && wait.has(x.id)) { wait.get(x.id)(x); wait.delete(x.id); return; }
    if (x.method === 'Runtime.exceptionThrown') errs.push('EXCEPTION ' + ((x.params.exceptionDetails.exception || {}).description || x.params.exceptionDetails.text));
    if (x.method === 'Runtime.consoleAPICalled' && x.params.type === 'error') errs.push('console.error ' + x.params.args.map(a => a.value || a.description || '').join(' '));
    if (x.method === 'Log.entryAdded' && x.params.entry.level === 'error' && !/fonts\.(googleapis|gstatic)|favicon/.test(x.params.entry.url || x.params.entry.text)) errs.push('log ' + x.params.entry.text + ' ' + (x.params.entry.url || ''));
  });
  const send = (method, params) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const ev = async code => { const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }); if (r.result && r.result.exceptionDetails) throw new Error('evaluate: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result && r.result.result ? r.result.result.value : undefined; };
  const Hm = code => ev(`Promise.resolve(window.__H(${JSON.stringify(code)}))`);
  const until = async (code, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { try { if (await ev(code)) return true; } catch (e) { /* not yet */ } await sleep(120); } throw new Error('timed out: ' + (what || code)); };
  const shot = async (name, sel, o) => {
    o = o || {};
    const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b0 = e.getBoundingClientRect(); window.scrollTo(0, Math.max(0, b0.top + scrollY - 130)); const b = e.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }; })()`);
    if (!r) { console.log('  (no ' + sel + ' for ' + name + ')'); return; }
    await sleep(200);
    const pad = o.pad || 0, h = Math.min(o.maxH || 3800, r.h + pad * 2 + (o.extraH || 0));
    const p = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: h, scale: 1 } });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(p.result.data, 'base64'));
    console.log('  shot', name, Math.round(r.w) + '×' + Math.round(h));
  };
  // a real click on an element of the page (the page's own listeners)
  const clickSel = async sel => { const n = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.click(); return true; })()`); if (!n) throw new Error('no element ' + sel); await sleep(150); };
  const text = sel => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; })()`);
  const kids = () => Hm(`JSON.stringify(ffRows().filter(r => !r.parent).map(r => r.colour + '|' + r.size + '|' + r.sku))`).then(JSON.parse);
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT }).catch(() => send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT }));

  const open = async (r, tab) => {
    await send('Page.navigate', { url: `http://127.0.0.1:3123/?r=${r}#create` });
    await until(`typeof window.__H === 'function' && !!document.getElementById('appView') && !document.getElementById('appView').classList.contains('hide')`, 20000, 'the app signed in');
    await ev(`document.getElementById('tabCreate').click()`);
    await until(`!document.getElementById('paneCreate').classList.contains('hide') && !!document.querySelector('#clPane [data-cw="tab"][data-cw-v="${tab}"]')`, 15000, 'Create Listing open');
    await ev(`document.querySelector('#clPane [data-cw="tab"][data-cw-v="${tab}"]').click()`);
    await sleep(300);
    await Hm(`fetch('/tpl.xlsm').then(r => r.arrayBuffer()).then(b => ffTemplateUpload(new File([b], 'TABLECLOTH_2.xlsm')))`);
    await sleep(700);
  };

  const typeIn = async (sel, v) => { await ev(`(() => { const t = document.querySelector(${JSON.stringify(sel)}); t.focus(); t.value = ${JSON.stringify(v)}; t.dispatchEvent(new Event('input', { bubbles: true })); })()`); await sleep(650); };
  const card = () => text('#clPane [data-bk-card]').then(x => x || '');
  const openBlock = () => text('#clPane .bk-block.is-open .bk-open');
  const blocks = () => Hm(`JSON.stringify(ffS().blocks.map(b => b.colours))`);

  console.log('== A · New listing: Black = 101, White = 102, Green = 103 × 3 sizes ==');
  await open(1, 'new');
  await Hm(`Object.assign(cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Black = 101\\nWhite = 102\\nGreen = 103', sizes: '60x60\\n60x90\\n60x120', price: '39.99', design: 'Marigold' }); cwSync(); CL.step = 2; clDraw();`);
  await sleep(300);
  ok('step 2 has the Colour + size card, All combinations on: "3 colours × 3 sizes = 9 rows"', /3 colours × 3 sizes = 9 rows/.test(await card()), await card());
  await shot('A1-all-combinations', '#clPane [data-bk-card]', { pad: 8 });
  await clickSel('#clPane [data-bk="mode"][data-bk-v="blocks"]');
  ok('switch clicked: Block 1 = Black (the 1st colour), open, no size ticked, no rows; "Not in a block yet: White, Green"', /^Block 1/.test(await openBlock() || '') && (await blocks()) === '[["black"]]' && (await kids()).length === 0 && /Not in a block yet: White, Green/.test(await card()), [await openBlock(), await kids(), await card()]);
  ok('…its colour is a label; all 3 sizes are chips, none ticked', (await text('#clPane .bk-block.is-open [data-bk-col="black"]')) === 'Black' && (await ev(`document.querySelectorAll('#clPane .bk-block.is-open [data-bk="z"]').length`)) === 3 && (await ev(`document.querySelectorAll('#clPane .bk-block.is-open [data-bk="z"].is-on').length`)) === 0);
  await shot('A2-blocks-first', '#clPane [data-bk-card]', { pad: 8 });
  for (const z of ['60x60', '60x90', '60x120']) await clickSel(`#clPane .bk-block.is-open [data-bk="z"][data-bk-k="${z}"]`);
  ok('3 chips clicked → Black × 3 rows', JSON.stringify(await kids()) === JSON.stringify(['Black|60x60|RTC101-6060', 'Black|60x90|RTC101-6090', 'Black|60x120|RTC101-60120']), await kids());
  await clickSel('#clPane [data-bk="add"]');
  ok('+ Add block → Block 2 = White (the next colour), open, no size ticked', /^Block 2/.test(await openBlock() || '') && (await text('#clPane .bk-block.is-open [data-bk-col="white"]')) === 'White' && (await ev(`document.querySelectorAll('#clPane .bk-block.is-open [data-bk="z"].is-on').length`)) === 0, await openBlock());
  await clickSel('#clPane .bk-block.is-open [data-bk="z"][data-bk-k="60x60"]');
  await clickSel('#clPane [data-bk="add"]');
  ok('+ Add block → Block 3 = Green', /^Block 3/.test(await openBlock() || '') && (await text('#clPane .bk-block.is-open [data-bk-col="green"]')) === 'Green');
  await clickSel('#clPane .bk-block.is-open [data-bk="z"][data-bk-k="60x90"]');
  await clickSel('#clPane .bk-block.is-open [data-bk="z"][data-bk-k="60x120"]');
  const six = ['Black|60x60|RTC101-6060', 'Black|60x90|RTC101-6090', 'Black|60x120|RTC101-60120', 'White|60x60|RTC102-6060', 'Green|60x90|RTC103-6090', 'Green|60x120|RTC103-60120'];
  ok('3 blocks by clicks = the 6 rows in block order (SKUs: no "-" after the prefix)', JSON.stringify(await kids()) === JSON.stringify(six), await kids());
  ok('…"6 rows from 3 blocks"; blocks 1 and 2 one line each', /6 rows from 3 blocks/.test(await card()) && (await ev(`document.querySelectorAll('#clPane .bk-block:not(.is-open)').length`)) === 2, await card());
  ok('…every colour has a block: "+ Add block" greyed, "Every colour has a block"', (await ev(`document.querySelector('#clPane [data-bk="add"]').disabled`)) === true && /Every colour has a block/.test(await card()));
  const taken = await Hm(`JSON.stringify(ffRows().filter(r => r.taken).map(r => r.sku))`), warns = await ev(`[...document.querySelectorAll('#clPane .bk-block .bk-bh')].map(x => !!x.querySelector('.ff-warn'))`);
  ok('…Block 1\'s ⚠: RTC101-6060 / RTC101-6090 are our listings RTC-101-6060 / -6090 (the same SKU for clashes); the other blocks clear', taken === '["RTC101-6060","RTC101-6090"]' && JSON.stringify(warns) === '[true,false,false]', [taken, warns]);
  await shot('A3-three-blocks', '#clPane [data-bk-card]', { pad: 8 });
  // a colour typed at the top later: its own block (Block 4 = Navy), a size clicked → 7 rows; ✕ and out at the top → 6 again
  const box = '#clPane [data-cw-in="colours"]';
  await typeIn(box, 'Black = 101\nWhite = 102\nGreen = 103\nNavy = 201');
  ok('a colour typed at the top (Navy = 201) → its own block, Block 4 = Navy', (await blocks()) === '[["black"],["white"],["green"],["navy"]]' && /^Block 4/.test(await openBlock() || ''), [await blocks(), await openBlock()]);
  await clickSel('#clPane .bk-block.is-open [data-bk="z"][data-bk-k="60x60"]');
  ok('…60x60 clicked in it → 7 rows (Navy 60x60 = RTC201-6060)', (await kids()).length === 7 && (await kids()).includes('Navy|60x60|RTC201-6060'), await kids());
  await shot('A4-typed-colour', '#clPane .bk-block.is-open', { pad: 6 });
  await clickSel('#clPane .bk-block.is-open [data-bk="del"]');
  await typeIn(box, 'Black = 101\nWhite = 102\nGreen = 103');
  ok('✕ on its block and out at the top: the 6 rows again', JSON.stringify(await kids()) === JSON.stringify(six) && (await Hm(`ffS().blocks.length`)) === 3, await kids());
  await clickSel('#clPane .bk-block:not(.is-open) [data-bk="open"]');   // a closed block opens (the open one closes)
  ok('a click on a closed block\'s line opens it (one open at a time)', (await ev(`document.querySelectorAll('#clPane .bk-block.is-open').length`)) === 1 && /^Block \d/.test(await openBlock() || ''), await openBlock());
  await shot('A5-block-open', '#clPane [data-bk-card]', { pad: 8 });
  await Hm('cnGenerate().then(() => cnUse())'); await sleep(300);
  await Hm(`CL.step = 3; Object.assign(ffS(), { exempt: true, fulfil: 'FBA', parentSku: 'RTC-BLK-P' }); FF.open = Object.assign(FF.open || {}, { adv: true }); clDraw();`);
  await sleep(500);
  const order = await ev(`[...document.querySelectorAll('#clPane [data-ff-order] li')].map(l => l.textContent.replace(/\\s+/g, ' ').trim())`);
  ok('step 3: the rows list = the 6 block rows', order.length === 6 && /^1\. Black · 60x60 Inch — RTC101-6060/.test(order[0]) && /^6\. Green · 60x120 Inch — RTC103-60120/.test(order[5]), order);
  ok('…the table: 1 parent + 6', /Rows 7 \(1 parent \+ 6\)/.test(await ev(`document.querySelector('#clPane #ffBox').textContent.replace(/\\s+/g, ' ')`)));
  ok('…"Prices and stock" asks 3 sizes', (await ev(`document.querySelectorAll('#clPane [data-ff-price]').length`)) === 3, await ev(`document.querySelectorAll('#clPane [data-ff-price]').length`));
  await ev(`(() => { const t = document.querySelector('#clPane [data-ff-in="startSku"]'); t.value = 'RTCDH-001'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(700);
  if (await ev(`!!document.querySelector('#clPane [data-ff="seqapply"]')`)) { await clickSel('#clPane [data-ff="seqapply"]'); await sleep(400); }
  const SEQ = ['RTCDH-001', 'RTCDH-002', 'RTCDH-003', 'RTCDH-004', 'RTCDH-005', 'RTCDH-006'];
  ok('Starting SKU RTCDH-001: 001 … 006 across the blocks, in block order', JSON.stringify((await kids()).map(k => k.split('|')[2])) === JSON.stringify(SEQ), await kids());
  await ev(`document.getElementById('ffFillAll') && (document.getElementById('ffFillAll').style.position = 'static')`);
  await shot('A6-step3-skus', '#clPane [data-ff-skgrid]', { pad: 40, extraH: 420 });
  await clickSel('#clPane [data-ff="check"]');
  await sleep(500);
  const chk = await Hm(`JSON.stringify({ e: FF.checked.errs.length, rows: FF.checked.rows, first: FF.checked.errs.slice(0, 6).map(e => e.sku + ': ' + e.msg) })`).then(JSON.parse);
  console.log('  Check rows:', JSON.stringify(chk));
  ok('Check rows ran over 7 rows (1 parent + 6)', chk.rows === 7, chk);
  // the file itself: its SKUs in order (the .txt the download builds — the same rows the .xlsm gets)
  const SKU_RE = /^(RTCDH-00\d|RTC-BLK-P)$/;
  const txt = await Hm(`ffBuildTxt().text`);
  // the children's lines (the parent's "Available in Black: …; White: 60x60 Inch; Green: 60x90 …" line names every colour's sizes)
  const kidLines = txt.split('\n').filter(l => /\tRTCDH-00\d\t|^RTCDH-00\d\t/.test(l));
  const fileSkus = txt.split('\n').map(l => l.split('\t')).filter(c => c.some(x => SKU_RE.test(x))).map(c => c.find(x => SKU_RE.test(x)));
  ok('the file: the parent + the 6 block rows, in block order; no child row names a pair that was not picked (White 60x90, Green 60x60)', JSON.stringify(fileSkus) === JSON.stringify(['RTC-BLK-P'].concat(SEQ)) && kidLines.length === 6 && !kidLines.some(l => /\bWhite\b[^\n]*60x90|\bGreen\b[^\n]*60x60 Inch/.test(l)), [fileSkus, kidLines.length, kidLines.filter(l => /\bWhite\b[^\n]*60x90|\bGreen\b[^\n]*60x60 Inch/.test(l)).map(l => l.slice(0, 200))]);
  const theme = await Hm(`(() => { const c = FF.tpl[ffPt()].cols.find(x => /^variation_theme/.test(x.name)); return c ? ffTheme(c) : 'no column'; })()`);
  ok('the variation theme: colour and size vary → a COLOR/SIZE theme', /colou?r.*size|size.*colou?r/i.test(theme), theme);
  const inFile = JSON.parse(await Hm(`ffBuildXlsx().then(async x => { const f = await lcUnzip(x.bytes, () => true); const t = Object.entries(f).filter(([n]) => /xl.(worksheets|sharedStrings)/.test(n)).map(([n, b]) => new TextDecoder().decode(b)).join(' '); return JSON.stringify({ skus: [...new Set(t.match(/RTCDH-00[0-9]|RTC-BLK-P/g) || [])].sort(), xlsm: x.xlsm, kb: Math.round(x.bytes.length / 1024), titles: (t.match(/Ridhi [^<]*?Tablecloth[^<]*?Inch/g) || []).slice(0, 12) }); })`));
  console.log('  built file:', JSON.stringify(inFile));
  ok('the built .xlsm holds exactly the parent + the 6 block SKUs', JSON.stringify(inFile.skus) === JSON.stringify(['RTC-BLK-P'].concat(SEQ).sort()), inFile);
  ok('…no title for a pair that was not picked (White 60x90, Green 60x60)', !inFile.titles.some(t => /White.*60x90|Green.*60x60 Inch/.test(t)), inFile.titles);
  if (!chk.e) {
    await clickSel('#clPane [data-ff="dl"]');
    await sleep(1500);
    const f = fs.readdirSync(OUT).filter(n => /\.xls[xm]$/.test(n));
    ok('Download: the flat file is saved', f.length > 0, fs.readdirSync(OUT));
  } else console.log('  (download not clicked: Check rows has errors on this fixture template — the rows above are what it would write)');

  console.log('== B · Existing listing (family RTC-BLK-P: Black 60x60, Black 60x90) ==');
  await open(2, 'clone');
  await Hm(`CL.src = 'RTC-101-6060'; CL.step = 2; return clClone('RTC-101-6060')`.replace('return ', ''));
  await sleep(400);
  await Hm(`Object.assign(cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Black = 101\\nWhite = 102', sizes: '60x60\\n60x90\\n60x120', price: '39.99' }); cwSync(); CL.step = 2; clDraw();`);
  await sleep(300);
  console.log('  copied:', await Hm(`CL.cloned + ' · ' + CL.parentSku + ' · ' + CL.brand + ' · family ' + bkFamily().size`));
  const cardB = await card();
  ok('the family read only: "Already in the family (2)" Black 60x60 / 60x90', /Already in the family \(2\)/.test(cardB) && /RTC-101-6060/.test(cardB) && /RTC-101-6090/.test(cardB), cardB);
  ok('All combinations: 2 × 3 = 6 pairs, 2 skipped → 4 rows built like RTC-101-6060 (the dash rule); the skipped ones greyed, their SKUs never renamed', JSON.stringify(await kids()) === JSON.stringify(['Black|60x120|RTC101-60120', 'White|60x60|RTC102-6060', 'White|60x90|RTC102-6090', 'White|60x120|RTC102-60120']) && /Skipped — already in the family: Black · 60x60 Inch \(RTC-101-6060\), Black · 60x90 Inch \(RTC-101-6090\)/.test(cardB), [await kids(), cardB]);
  await shot('B1-existing-all', '#clPane [data-bk-card]', { pad: 8 });
  await clickSel('#clPane [data-bk="mode"][data-bk-v="blocks"]');
  ok('blocks: Block 1 = Black, no size ticked, no rows', (await blocks()) === '[["black"]]' && (await kids()).length === 0, [await blocks(), await kids()]);
  for (const z of ['60x60', '60x90', '60x120']) await clickSel(`#clPane .bk-block.is-open [data-bk="z"][data-bk-k="${z}"]`);
  await clickSel('#clPane [data-bk="add"]');
  await clickSel('#clPane .bk-block.is-open [data-bk="z"][data-bk-k="60x60"]');
  ok('Black × 3 sizes (2 the family\'s) + Block 2 White × 60x60 → 2 new rows only', JSON.stringify(await kids()) === JSON.stringify(['Black|60x120|RTC101-60120', 'White|60x60|RTC102-6060']), await kids());
  await clickSel('#clPane [data-bk-block] [data-bk="open"]');
  const b1 = await text('#clPane .bk-block.is-open [data-bk-rows]');
  ok('block 1 shows the family\'s pairs greyed: "already in the family (RTC-101-6060) — skipped"', /Black · 60x60 Inch → already in the family \(RTC-101-6060\) — skipped/.test(b1 || ''), b1);
  const s1 = await text('#clPane [data-bk-block] [data-bk-sum]');
  await shot('B2-existing-blocks', '#clPane [data-bk-card]', { pad: 8 });
  await Hm(`CL.step = 3; Object.assign(ffS(), { exempt: true, fulfil: 'FBA', parentSku: 'RTC-BLK-P' }); clDraw();`);
  await sleep(500);
  const order2 = await ev(`[...document.querySelectorAll('#clPane [data-ff-order] li')].map(l => l.textContent.replace(/\\s+/g, ' ').trim())`);
  ok('step 3: 2 rows + 2 greyed "already in the family, skipped"', order2.length === 4 && order2.filter(l => /already in the family/.test(l)).length === 2, [order2, s1]);
  await shot('B3-existing-step3', '#clPane [data-ff-order]', { pad: 30, extraH: 60 });
  const asked = JSON.parse(await get('http://127.0.0.1:3123/__asked'));
  const sends = asked.filter(q => q.lcreate || q.lfeed || q.lfix === 'patch' || q.lfix === 'put');
  ok('nothing sent to Amazon (no create / patch / feed call)', sends.length === 0, sends);
  ok('no page errors', !errs.length, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  console.log('PAGE ERRORS:', errs.length ? '\n' + errs.join('\n') : 'none');
  ws.close();
  stopAll();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('DRIVE FAILED', e && e.stack || e); stopAll(); process.exit(1); });
