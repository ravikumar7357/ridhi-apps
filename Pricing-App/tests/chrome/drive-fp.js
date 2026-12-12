// node drive-fp.js <Pricing-App dir> <out dir> — the Parent SKU box, the family's measurements by vote, the SKU rule: real clicks in headless Chrome.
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
setTimeout(() => { console.log('WATCHDOG: stuck at ' + (global.__step || '?')); process.exit(2); }, +(process.env.WD || 240000)).unref();
(async () => {
  const srv = spawn(process.execPath, [path.join(H, 'serve-fp.js'), path.join(APP, 'public')], { stdio: 'ignore' }); procs.push(srv);
  const prof = path.join(H, 'prof-fp'); fs.rmSync(prof, { recursive: true, force: true });
  const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--remote-debugging-port=9334', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1366,900', 'about:blank'], { stdio: 'ignore' }); procs.push(chrome);
  let target;
  for (let i = 0; i < 80 && !target; i++) { await sleep(150); try { target = JSON.parse(await get('http://127.0.0.1:9334/json/list')).find(t => t.type === 'page'); } catch (e) { /* not up yet */ } }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const wait = new Map(), errs = [];
  ws.addEventListener('message', m => {
    const x = JSON.parse(m.data);
    if (x.method === 'Page.javascriptDialogOpening') { errs.push('DIALOG ' + x.params.type + ' ' + x.params.message); console.log('  DIALOG', x.params.type, x.params.message.slice(0, 200)); send('Page.handleJavaScriptDialog', { accept: true }); }
    if (x.id && wait.has(x.id)) { wait.get(x.id)(x); wait.delete(x.id); return; }
    if (x.method === 'Runtime.exceptionThrown') errs.push('EXCEPTION ' + ((x.params.exceptionDetails.exception || {}).description || x.params.exceptionDetails.text));
    if (x.method === 'Runtime.consoleAPICalled' && x.params.type === 'error') errs.push('console.error ' + x.params.args.map(a => a.value || a.description || '').join(' '));
    if (x.method === 'Log.entryAdded' && x.params.entry.level === 'error' && !/fonts\.(googleapis|gstatic)|favicon/.test(x.params.entry.url || x.params.entry.text)) errs.push('log ' + x.params.entry.text + ' ' + (x.params.entry.url || ''));
  });
  const send = (method, params) => new Promise(r => { if (method !== 'Runtime.evaluate') global.__step = method + ' ' + JSON.stringify(params || {}).slice(0, 80); else global.__step = 'eval ' + String((params || {}).expression).slice(0, 120); const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const ev = async code => { const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }); if (r.result && r.result.exceptionDetails) throw new Error('evaluate: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result && r.result.result ? r.result.result.value : undefined; };
  const Hm = code => ev(`Promise.resolve(window.__H(${JSON.stringify(code)}))`);
  const until = async (code, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { try { if (await ev(code)) return true; } catch (e) { /* not yet */ } await sleep(120); } throw new Error('timed out: ' + (what || code)); };
  const shot = async (name, sel, o) => {
    o = o || {};
    await ev("(() => { if (!document.getElementById('shotcss')) { const s = document.createElement('style'); s.id = 'shotcss'; s.textContent = '.ff-fillall{position:static!important}'; document.head.appendChild(s); } })()");
    const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b0 = e.getBoundingClientRect(); window.scrollTo(0, Math.max(0, b0.top + scrollY - 130)); const b = e.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }; })()`);
    if (!r) { console.log('  (no ' + sel + ' for ' + name + ')'); return; }
    await sleep(200);
    const pad = o.pad || 0, h = Math.min(o.maxH || 3800, r.h + pad * 2 + (o.extraH || 0));
    const p = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: h, scale: 1 } });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(p.result.data, 'base64'));
    // a capture beyond the viewport resizes it for a moment: the size set back and settled before the next click
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(250);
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

  console.log('== 1 · Existing listing: type RTC-200-6060, click "Copy from this SKU" ==');
  await open(1, 'clone');
  await Hm(`CL.step = 2; clDraw()`); await sleep(300);
  await typeIn('#clPane [data-cl-in="src"]', 'RTC-200-6060');
  await clickSel('#clPane [data-cl="clone"]');
  await until(`window.__H("CL.cloned === 'RTC-200-6060' && !CL.busy")`, 15000, 'the copy');
  await sleep(500);
  ok('the Parent SKU box beside "Copy from this SKU", prefilled RTC-148-P', (await ev(`(document.querySelector('#clPane [data-cw-in="parentSku"]') || {}).value`)) === 'RTC-148-P');
  let st = await text('#clPane [data-fp-st]');
  ok('…"✓ RTC-148-P — a parent in our Ridhi listings · variation type Size & colour · 14 children"', /✓ RTC-148-P — a parent in our Ridhi listings · variation type Size & colour · 14 children/.test(st || ''), st);
  await shot('1-parent-box', '#clPane [data-fp-box]', { pad: 30, extraH: 70 });
  await typeIn('#clPane [data-cw-in="parentSku"]', 'CPC-RT-P');
  st = await text('#clPane [data-fp-st]');
  ok('typed CPC-RT-P: "✗ CPC-RT-P is a CPC parent — a Ridhi listing can\'t go under it"', /CPC-RT-P is a CPC parent — a Ridhi listing can't go under it/.test(st || ''), st);
  ok('…the box kept the focus while typing', await ev(`document.activeElement && document.activeElement.dataset && document.activeElement.dataset.cwIn === 'parentSku'`));
  await shot('2-parent-other-brand', '#clPane [data-fp-box]', { pad: 30, extraH: 50 });
  await typeIn('#clPane [data-cw-in="parentSku"]', 'RTC-148-P');
  st = await text('#clPane [data-fp-st]');
  ok('back to RTC-148-P: ✓ again', /✓ RTC-148-P/.test(st || ''), st);
  const copiedTitle = await Hm(`CL.title`);
  ok('nothing taken from the parent: the title is the copied SKU\'s', /Colour 0/.test(copiedTitle) && !/PARENT ONLY/.test(await Hm(`JSON.stringify(CL)`)), copiedTitle);

  console.log('== 2 · Marigold = 148, Saffron = 149 × 60x60, 60x90, 60x150 → step 3 ==');
  await Hm(`Object.assign(cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Marigold = 148\\nSaffron = 149', sizes: '60x60\\n60x90\\n60x150', price: '39.99' }); cwSync(); Object.assign(ffS(), { exempt: true, fulfil: 'FBA' }); clDraw();`);
  await sleep(300);
  const before = JSON.parse(await get('http://127.0.0.1:3123/__asked')).length;
  const goBtn = await ev(`!!document.querySelector('#clPane [data-cw="go"][data-cw-n="3"]:not([disabled])')`);
  if (goBtn) await clickSel('#clPane [data-cw="go"][data-cw-n="3"]'); else await Hm(`CL.step = 3; clDraw()`);
  console.log('  step 3 by', goBtn ? 'its step button' : 'CL.step (no enabled step button)');
  let sawProg = false;
  for (let i = 0; i < 60; i++) { const p = await text('#clPane [data-fp-prog]'); if (p && /Reading the family's measurements/.test(p)) sawProg = true; if (p && /Family measurements: 14/.test(p)) break; await sleep(100); }
  const prog = await text('#clPane [data-fp-prog]');
  ok('the progress line while reading, then "Family measurements: 14 children of RTC-148-P read (read only)"', /Family measurements: 14 children of RTC-148-P read \(read only\)/.test(prog || ''), [sawProg, prog]);
  console.log('  saw "Reading the family\'s measurements n/14" while it read:', sawProg);
  const reads = JSON.parse(await get('http://127.0.0.1:3123/__asked')).slice(before).filter(q => q.lfix === 'get');
  ok('14 children read with ?lfix=get (the 60x60 and 60x90 ones), Ridhi', reads.length === 14 && reads.every(q => q.brand === 'SP'), reads.map(q => q.sku));
  ok('no parent row; the SKUs section shows the existing parent', (await Hm(`ffRows().some(r => r.parent)`)) === false && /RTC-148-P/.test(await text('#clPane [data-fp-par]') || ''), await text('#clPane [data-fp-par]'));
  await shot('3-step3-parent', '#clPane [data-ff-skgrid]', { pad: 20, extraH: 160 });
  const fa = await text('#clPane [data-ff-fa^="item_package_weight"][data-ff-fa$="#1.value"]');
  ok('Fill for all rows · Package Weight: "from the family: 7 of 10 (60x60)"', /60x60 Inch ?from the family: 7 of 10 \(60x60\)/.test(fa || ''), fa);
  ok('…60x90: "the family is split — type it: 25 Pounds (2) · 26 Pounds (2) of 4 (60x90)"', /the family is split — type it: 25 Pounds \(2\) · 26 Pounds \(2\) of 4 \(60x90\)/.test(fa || ''), fa);
  ok('…60x150: "no 60x150 Inch child in the family — the family has: 20 Pounds (60x60) · 25 Pounds / 26 Pounds (60x90)"', /no 60x150 Inch child in the family — the family has: 20 Pounds \(60x60\) · 25 Pounds \/ 26 Pounds \(60x90\)/.test(fa || ''), fa);
  await shot('4-fill-for-all-rows', '#clPane .ff-fillall', { pad: 6, maxH: 1400 });
  const cell = (colour, size, re) => Hm(`(() => { const t = FF.tpl.TABLECLOTH, rows = ffRows(), r = rows.find(x => x.colour === ${JSON.stringify(colour)} && x.size === ${JSON.stringify(size)}), c = ffCells(r, t, ffAttrPlain(), ffParentOf(rows)); return c[t.cols.findIndex(x => ${re}.test(x.name.replace(/\\[[^\\]]*\\]/g, '')))]; })()`);
  ok('the file: Marigold 60x60 package weight 20 Pounds, length 16; 60x90 length 18, weight empty (asked)', (await cell('Marigold', '60x60', '/^item_package_weight#1\\.value$/')) === '20' && (await cell('Marigold', '60x60', '/^item_package_weight#1\\.unit$/')) === 'Pounds'
    && (await cell('Marigold', '60x60', '/^item_package_dimensions#1\\.length\\.value$/')) === '16' && (await cell('Marigold', '60x90', '/^item_package_dimensions#1\\.length\\.value$/')) === '18' && (await cell('Marigold', '60x90', '/^item_package_weight#1\\.value$/')) === '',
    [await cell('Marigold', '60x60', '/^item_package_weight#1\\.value$/'), await cell('Marigold', '60x90', '/^item_package_weight#1\\.value$/')]);
  ok('…each row: Parent SKU RTC-148-P, Child, COLOR/SIZE', (await cell('Saffron', '60x150', '/^child_parent_sku_relationship#1\\.parent_sku$/')) === 'RTC-148-P' && (await cell('Saffron', '60x150', '/^parentage_level#1\\.value$/')) === 'Child' && (await cell('Saffron', '60x150', '/^variation_theme#1\\.name$/')) === 'COLOR/SIZE');
  // type into the 60x90 box of Package Weight (the tie)
  await typeIn('#clPane [data-ff-fz$="|60x90"][data-ff-fz^="item_package_weight"]', '25.5');
  ok('typing 25.5 in the 60x90 box: the file says 25.5', (await cell('Marigold', '60x90', '/^item_package_weight#1\\.value$/')) === '25.5');
  await typeIn('#clPane [data-ff-fz$="|60x60"][data-ff-fz^="item_package_weight"]', '21');
  ok('typing 21 for 60x60: the typed value wins over the family\'s 20', (await cell('Marigold', '60x60', '/^item_package_weight#1\\.value$/')) === '21');

  console.log('== 3 · the SKU rule: built like the Copy-from SKU, the dash rule (13 Dec 2026) ==');
  ok('automatic SKUs: RTC148-6060 … RTC149-60150 (no "-" after the prefix)', JSON.stringify(await kids()) === JSON.stringify(['Marigold|60x60|RTC148-6060', 'Marigold|60x90|RTC148-6090', 'Marigold|60x150|RTC148-60150', 'Saffron|60x60|RTC149-6060', 'Saffron|60x90|RTC149-6090', 'Saffron|60x150|RTC149-60150']), await kids());
  const pl = await text('#clPane [data-ff-skp]');
  ok('the line: "Built like RTC-200-6060 — prefix RTC + our colour code + “-” + the size … · the dash rule … → new: RTC148-6060, RTC148-6090 … RTC149-60150"', /Built like RTC-\d+-\d+ — prefix RTC \+ our colour code \+ “-” \+ the size the way it writes its \S+ → \d+ · the dash rule: no “-” after the prefix → new: RTC148-6060, RTC148-6090 … RTC149-60150/.test(pl || ''), pl);
  await shot('4b-built-like', '#clPane [data-ff-skgrid]', { pad: 14 });
  await typeIn('#clPane [data-ff-in="startSku"]', 'RTC-148-001');
  await Hm(`ffRedraw()`); await sleep(300);
  const sq = await text('#clPane [data-ff-startsku]');
  ok('Starting SKU RTC-148-001: "New SKUs: RTC148-001, RTC148-002 … RTC148-006" and "Use RTC148-001?"', /New SKUs: RTC148-001, RTC148-002 … RTC148-006/.test(sq || '') && /Use RTC148-001\?/.test(sq || ''), sq);
  await shot('5-starting-sku', '#clPane [data-ff-startsku]', { pad: 14 });
  await typeIn('#clPane [data-ff-in="startSku"]', ''); await Hm(`ffRedraw()`); await sleep(200);
  await Hm(`FF.open = Object.assign(FF.open || {}, { adv: true }); ffRedraw()`); await sleep(200);
  await typeIn('#clPane [data-ff-in="skus"]', '\n\n\nRTC-149-6060');
  await Hm(`ffRedraw()`); await sleep(300);
  const ord = await text('#clPane [data-ff-order]');
  ok('typed RTC-149-6060: kept as typed (typed wins), "Use RTC149-6060?" beside it', /Saffron · 60x60 Inch — RTC-149-6060 Use RTC149-6060\?/.test(ord || ''), ord);
  await shot('6-rows-typed-sku', '#clPane [data-ff-order]', { pad: 14 });
  await clickSel('#clPane [data-ff-order] [data-ff="usesku"]');
  ok('…clicked (one click): Saffron · 60x60 is RTC149-6060', (await kids()).includes('Saffron|60x60|RTC149-6060'), await kids());
  await typeIn('#clPane [data-ff-in="skus"]', ''); await Hm(`ffRedraw()`); await sleep(200);
  await clickSel('#clPane [data-ff="check"]');
  await sleep(600);
  const chk = await ev(`document.getElementById('clPane').innerText`);
  ok('Check rows: "RTC148-6090 is already a listing of ours" (the CPC listing RTC-148-6090 = RTC148-6090)', /RTC148-6090 is already a listing of ours/.test(chk), (chk.match(/.{0,120}already a listing of ours.{0,40}/) || [''])[0]);

  console.log('== 4 · a new family: the parent offered ==');
  await Hm(`CL.step = 2; clDraw()`); await sleep(200);
  await typeIn('#clPane [data-cw-in="parentSku"]', '');
  await Hm(`cwWb().design = ''; CL.step = 3; FF.memo.k = ''; clDraw()`); await sleep(400);
  const par = await text('#clPane [data-ff-skgrid]');
  ok('empty Parent SKU, no design: "Use RTCP?" + "type a design name for a clearer parent SKU (e.g. RTCMARIGOLD-P)"', /Use RTCP\?/.test(par || '') && /type a design name for a clearer parent SKU \(e\.g\. RTCMARIGOLD-P\)/.test(par || ''), par);
  await shot('7-new-parent-offer', '#clPane [data-ff-skgrid]', { pad: 14 });
  await clickSel('#clPane [data-ff-paroffer]');
  ok('…clicked: the parent row is RTCP', (await Hm(`(ffRows()[0] || {}).sku`)) === 'RTCP');

  const all = JSON.parse(await get('http://127.0.0.1:3123/__asked'));
  const sends = all.filter(q => !(q.cache || q.lfix === 'get' || q.lfix === 'schema' || q.task === 'status' || q.daily));
  ok('nothing sent to Amazon: every call a read (cache, schema, ?lfix=get, AI status, the sales read on load)', sends.length === 0, sends);
  ok('no page errors', !errs.length, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  console.log('PAGE ERRORS:', errs.length ? '\n' + errs.join('\n') : 'none');
  ws.close();
  stopAll();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('DRIVE FAILED', e && e.stack || e); stopAll(); process.exit(1); });
