// node drive-sz.js <Pricing-App dir> <out dir> — THE SIZE IN A NEW SKU IS WRITTEN LIKE THE COPY-FROM SKU (14 Dec 2026): real clicks in headless Chrome.
// RTCR296-60 → RTCR…-90 / -45 / -60 (Step 2 and step 3), a model in our Round sizes codes keeps them, CPC bigger first (12060), the question
// asked once (90R clicked, remembered after a reload, Change, Other typed), the other brand asked for itself, the clash, nothing sent.
// (14 Dec 2026) A SET IS ITS OWN SIZE: the family's Ivory "Set of 2" never hides a new Ivory "Set of 4" (step 3, Check rows, the blocks' chips),
// napkins 20x20 in a Set of 4 and a Set of 6, each its price; the sticky "Fill for all rows" folds when it sticks and covers nothing.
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
  const srv = spawn(process.execPath, [path.join(H, 'serve-sz.js'), path.join(APP, 'public')], { stdio: 'ignore' }); procs.push(srv);
  const prof = path.join(H, 'prof-sz'); fs.rmSync(prof, { recursive: true, force: true });
  const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--remote-debugging-port=9337', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1366,900', 'about:blank'], { stdio: 'ignore' }); procs.push(chrome);
  let target;
  for (let i = 0; i < 80 && !target; i++) { await sleep(150); try { target = JSON.parse(await get('http://127.0.0.1:9337/json/list')).find(t => t.type === 'page'); } catch (e) { /* not up yet */ } }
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
    if (o.view) { // what the screen shows now (the box stuck at the top): no scrolling, no style change; the clip is in page places
      const v = await ev(`(() => { const p = ${o.pad || 0}, b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(), y = Math.max(0, b.top - p); return { y: y + scrollY, h: Math.min(innerHeight - y, b.height + p * 2 + ${o.extraH || 0}) }; })()`);
      const p = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: v.y, width: 1366, height: v.h, scale: 1 } });
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(p.result.data, 'base64'));
      console.log('  shot', name, '1366×' + Math.round(v.h), '(screen)');
      return;
    }
    await ev("(() => { if (!document.getElementById('shotcss')) { const s = document.createElement('style'); s.id = 'shotcss'; s.textContent = '.ff-fillall{position:static!important}'; document.head.appendChild(s); } })()");
    const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b0 = e.getBoundingClientRect(); window.scrollTo(0, Math.max(0, b0.top + scrollY - 130)); const b = e.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }; })()`);
    if (!r) { console.log('  (no ' + sel + ' for ' + name + ')'); return; }
    await sleep(200);
    const pad = o.pad || 0, h = Math.min(o.maxH || 3800, r.h + pad * 2 + (o.extraH || 0));
    const p = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: h, scale: 1 } });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(p.result.data, 'base64'));
    // a capture beyond the viewport resizes it for a moment: the size set back and settled before the next click
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    // the page as it really is again: the sticky box sticky (only the picture had it in its place)
    await ev("(() => { const s = document.getElementById('shotcss'); if (s) s.remove(); })()"); await sleep(250);
    console.log('  shot', name, Math.round(r.w) + '×' + Math.round(h));
  };
  // a real click on an element of the page (the page's own listeners)
  // a REAL click: the mouse pressed and released at the element's centre (Chrome's own events: mousedown, focus, mouseup, click)
  // (14 Dec 2026) a click whose element is covered (the sticky "Fill for all rows" box over it) is a failure, never worked around
  const missed = [];
  const realClick = async sel => {
    const at = () => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
    if (!(await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.scrollIntoView({ block: 'center', behavior: 'instant' }); return true; })()`))) throw new Error('no element ' + sel);
    // until it stands still (a list that scrolls smoothly moves under the mouse)
    let r = await at();
    for (let i = 0; i < 20; i++) { await sleep(60); const r2 = await at(); if (r2 && r && Math.abs(r2.x - r.x) < 0.5 && Math.abs(r2.y - r.y) < 0.5) break; r = r2; }
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y });
    // hovering can move things: measured again under the mouse, then pressed there
    await sleep(200);
    // a point the page itself says is on the element (elementFromPoint), away from its edges (a pressed button moves 1px)
    const pt = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); for (const fy of [0.6, 0.5, 0.7, 0.4, 0.8]) for (const fx of [0.5, 0.35, 0.65]) { const x = b.left + b.width * fx, y = b.top + b.height * fy, h = document.elementFromPoint(x, y); if (h && (h === e || e.contains(h))) return { x, y }; } return { x: b.left + b.width / 2, y: b.top + b.height / 2, miss: true }; })()`);
    if (pt) { r.x = pt.x; r.y = pt.y; if (pt.miss) { missed.push(sel); console.log('  (no clear point on ' + sel + ')'); } await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y }); await sleep(120); }
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 });
    await sleep(350);
  };
  const typeKeys = async text => { for (const ch of text) { await send('Input.insertText', { text: ch }); await sleep(15); } await sleep(300); };
  const text = sel => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; })()`);  const kids = () => Hm(`JSON.stringify((FF.memo.k = '', ffRows()).filter(r => !r.parent && !r.imp).map(r => r.sku))`).then(JSON.parse);
  const asks = () => ev(`[...document.querySelectorAll('#clPane [data-ff-skzask]')].map(e => e.textContent.replace(/\\s+/g, ' ').trim())`);
  const { tablecloth2 } = require(path.join(APP, 'tests/tablecloth2-fixture.js'));
  fs.writeFileSync(path.join(H, 'tpl-sz.xlsm'), Buffer.from(tablecloth2({ brands: ['Ridhi', 'CPC'] })));
  const ITK = 'item_type_keyword[marketplace_id=ATVPDKIKX0DER]#1.value';
  fs.writeFileSync(path.join(H, 'tpl-sz-candle.xlsm'), Buffer.from(tablecloth2({ pt: 'CANDLE', brands: ['Ridhi', 'CPC'], valid: { [ITK]: ['Home & Kitchen > Home Décor Products > Candles & Holders > Candles (candles)'] } })));
  fs.writeFileSync(path.join(H, 'tpl-sz-napkin.xlsm'), Buffer.from(tablecloth2({ pt: 'TABLE_NAPKIN', brands: ['Ridhi', 'CPC'], valid: { [ITK]: ['Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Cloth Napkins (cloth-napkins)'] } })));
  const TPL = { TABLECLOTH: 'tpl-sz.xlsm', CANDLE: 'tpl-sz-candle.xlsm', TABLE_NAPKIN: 'tpl-sz-napkin.xlsm' };
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  const openApp = async r => {
    await send('Page.navigate', { url: `http://127.0.0.1:3126/?r=${r}#create` });
    await until(`typeof window.__H === 'function' && !!document.getElementById('appView') && !document.getElementById('appView').classList.contains('hide')`, 20000, 'the app signed in');
    await ev(`document.getElementById('tabCreate').click()`);
    await until(`!document.getElementById('paneCreate').classList.contains('hide') && !!document.querySelector('#clPane [data-cw="tab"][data-cw-v="clone"]')`, 15000, 'Create Listing open');
  };
  // Existing listing: the template, then the Copy-from SKU typed and "Copy from this SKU" clicked (real clicks), then step 2's values
  const copyFrom = async (r, sku, wb, pt) => {
    await openApp(r);
    await realClick('#clPane [data-cw="tab"][data-cw-v="clone"]');
    await Hm(`fetch('/${TPL[pt || 'TABLECLOTH']}').then(r => r.arrayBuffer()).then(b => ffTemplateUpload(new File([b], '${pt || 'TABLECLOTH'}.xlsm')))`);
    await sleep(500);
    await Hm(`CL.step = 2; clDraw()`); await sleep(300);
    await realClick('#clPane [data-cl-in="src"]');
    await typeKeys(sku);
    await realClick('#clPane [data-cl="clone"]');
    try { await until(`window.__H("CL.cloned === '${sku}' && !CL.busy")`, 15000, 'the copy of ' + sku); }
    catch (e) { console.log('  STATE', await Hm(`JSON.stringify({ src: CL.src, cloned: CL.cloned, busy: CL.busy, msg: CL.msg, err: CL.err, box: (document.querySelector('#clPane [data-cl-in="src"]') || {}).value })`)); throw e; }
    await sleep(300);
    await Hm(`Object.assign(cwWb(), Object.assign({ product: 'Tablecloth', material: '100% Cotton', price: '39.99', method: 'block', print: 'Hand Block Print' }, ${JSON.stringify(wb)})); cwSync(); Object.assign(ffS(), { exempt: true, fulfil: 'FBA' }); clDraw()`);
    await sleep(400);
  };
  const toStep3 = async () => {
    const go = await ev(`!!document.querySelector('#clPane [data-cw="go"][data-cw-n="3"]:not([disabled])')`);
    if (go) await realClick('#clPane [data-cw="go"][data-cw-n="3"]'); else await Hm(`CL.step = 3; clDraw()`);
    await until(`window.__H("CL.step === 3 && !FP.busy && !!document.querySelector('#clPane [data-ff-skp]')")`, 15000, 'step 3 with the SKU line');
    await sleep(500);
    return go;
  };

  console.log('== 1 · Ridhi: Copy from RTCR296-60 (60 Round written "60") → 90 / 45 / 60 Round ==');
  await copyFrom(1, 'RTCR296-60', { brandName: 'Ridhi', colours: 'Marigold = 296\nRust = 305', sizes: '90 Round\n45 Round\n60 Round' });
  ok('the Copy-from SKU read: RTCR296-60, a Ridhi TABLECLOTH', (await Hm(`CL.cloned + '|' + CL.pt`)) === 'RTCR296-60|TABLECLOTH', await Hm(`CL.cloned + '|' + CL.pt`));
  // Step 2's one-SKU suggestion (create-listing.js clSkuSuggest — Prepare fills the SKU with it): read on the page; the 3-step screen has no box for it
  const sug = async (c, z) => JSON.parse(await Hm(`(CL.colour = '${c}', CL.size = '${z}', JSON.stringify(clSkuSuggest() || {}))`));
  let sg = await sug('Rust', '90 Round');
  ok('Step 2\'s suggestion: Rust · 90 Round → RTCR305-90 (never RTCR305-6R)', sg.sku === 'RTCR305-90' && !sg.taken, sg);
  sg = await sug('Rust', '45 Round');
  ok('…Rust · 45 Round → RTCR305-45, "already a listing of ours" (the other brand holds RTCR-305-45)', sg.sku === 'RTCR305-45' && !!sg.taken, sg);
  await Hm(`CL.colour = ''; CL.size = ''; clDraw()`); await sleep(200);
  const go1 = await toStep3();
  console.log('  step 3 by', go1 ? 'its step button (real click)' : 'CL.step');
  const k1 = await kids();
  ok('step 3: Marigold 90 / 45 Round → RTCR296-90, RTCR296-45 (its 60 Round is RTCR296-60 itself: skipped); Rust → RTCR305-90, RTCR305-45, RTCR305-60', JSON.stringify(k1) === JSON.stringify(['RTCR296-90', 'RTCR296-45', 'RTCR305-90', 'RTCR305-45', 'RTCR305-60']), k1);
  const l1 = await text('#clPane [data-ff-skp]');
  ok('the line: "Built like RTCR296-60 — prefix RTCR + our colour code + “-” + size · size written like RTCR296-60 (60 Round → 60) → RTCR296-90, RTCR296-45 … RTCR305-60 · the dash rule …"', /Built like RTCR296-60 — prefix RTCR \+ our colour code \+ “-” \+ size · size written like RTCR296-60 \(60 Round → 60\) → RTCR296-90, RTCR296-45 … RTCR305-60 · the dash rule: no “-” after the prefix/.test(l1 || ''), l1);
  ok('…no question and no "Round sizes" box (its codes are not used)', !(await asks()).length && !(await ev(`!!document.querySelector('#clPane [data-ff-roundrow]')`)));
  await shot('sz-2-built-like', '#clPane [data-ff-skgrid]', { pad: 16, extraH: 80 });
  await realClick('#clPane [data-ff="check"]');
  await sleep(700);
  let chk = await ev(`document.getElementById('clPane').innerText`);
  ok('Check rows (real click): "RTCR305-45 is already a listing of ours" — and no "how should it be written"', /RTCR305-45 is already a listing of ours/.test(chk) && !/written in the SKU/.test(chk), (chk.match(/.{0,80}already a listing of ours.{0,20}/) || [''])[0]);

  console.log('== 2 · Ridhi: Copy from RTC-305-6R (our Round sizes codes) keeps them ==');
  await copyFrom(2, 'RTC-305-6R', { brandName: 'Ridhi', colours: 'Ivory = 101', sizes: '60 Round\n132 Round\n45 Round' });
  await toStep3();
  const k2 = await kids();
  ok('60 Round → RTC101-4R, 132 Round → RTC101-12R, 45 Round (not in our list) → RTC101-45', JSON.stringify(k2) === JSON.stringify(['RTC101-4R', 'RTC101-12R', 'RTC101-45']), k2);
  const l2 = await text('#clPane [data-ff-skp]');
  ok('the line: "size written like RTC-305-6R (90 Round → 6R, our Round sizes codes) → RTC101-4R, RTC101-12R, RTC101-45"', /Built like RTC-305-6R — .*size written like RTC-305-6R \(90 Round → 6R, our Round sizes codes\) → RTC101-4R, RTC101-12R, RTC101-45/.test(l2 || ''), l2);
  ok('…the "Round sizes" box shown (its codes ARE used), no question', (await ev(`!!document.querySelector('#clPane [data-ff-roundrow]')`)) && !(await asks()).length);
  await shot('sz-3-6r-model', '#clPane [data-ff-skgrid]', { pad: 16, extraH: 80 });

  console.log('== 3 · CPC: Copy from CPCRV-080-12060 (60x120 written bigger first) ==');
  await copyFrom(3, 'CPCRV-080-12060', { brandName: 'CPC', colours: 'Indigo = 305', sizes: '60x90\n60x120\n90x150' });
  await toStep3();
  const k3 = await kids();
  ok('60x90 → CPCRV305-9060, 60x120 → CPCRV305-12060, 90x150 → CPCRV305-15090 (bigger first, like the model)', JSON.stringify(k3) === JSON.stringify(['CPCRV305-9060', 'CPCRV305-12060', 'CPCRV305-15090']), k3);
  const l3 = await text('#clPane [data-ff-skp]');
  ok('the line: "size written like CPCRV-080-12060 (60x120 → 12060) → CPCRV305-9060, CPCRV305-12060, CPCRV305-15090"', /Built like CPCRV-080-12060 — .*size written like CPCRV-080-12060 \(60x120 → 12060\) → CPCRV305-9060, CPCRV305-12060, CPCRV305-15090/.test(l3 || ''), l3);
  await shot('sz-4-12060-model', '#clPane [data-ff-skgrid]', { pad: 16, extraH: 80 });

  console.log('== 4 · the question: Copy from RTC-148-6090 (no round size in it) → 90 Round asked once ==');
  await copyFrom(4, 'RTC-148-6090', { brandName: 'Ridhi', colours: 'Teal = 310', sizes: '90 Round\n60x90' });
  await toStep3();
  let q = await asks();
  ok('step 3 asks: "How should 90 Round be written in the SKU? — the Copy-from SKU RTC-148-6090 has no round size like it; asked once for Ridhi TABLECLOTH, then remembered" with 90 · 90R · 6R · Other',
    q.length === 1 && /^How should 90 Round be written in the SKU\? — the Copy-from SKU RTC-148-6090 has no round size like it; asked once for Ridhi TABLECLOTH, then remembered/.test(q[0]) && ['90', '90R', '6R'].every(c => new RegExp(`(^| )${c}( |$)`).test(q[0])) && /Other: Use$/.test(q[0]), q);
  let k4 = await kids();
  ok('…the 90 Round row has no SKU yet (never guessed); 60x90 → RTC310-6090', JSON.stringify(k4) === JSON.stringify(['', 'RTC310-6090']), k4);
  const l4 = await text('#clPane [data-ff-skp]');
  ok('…the line says so: "90 Round: how is it written in the SKU? — answer below"', /90 Round: how is it written in the SKU\? — answer below/.test(l4 || ''), l4);
  await realClick('#clPane [data-ff="check"]');
  await sleep(700);
  chk = await ev(`document.getElementById('clPane').innerText`);
  ok('Check rows (real click): "90 Round: how should it be written in the SKU? — answer the question in step 3 (SKUs), asked once"', /90 Round: how should it be written in the SKU\? — answer the question in step 3 \(SKUs\), asked once/.test(chk), (chk.match(/.{0,40}written in the SKU.{0,80}/) || [''])[0]);
  await shot('sz-5-question', '#clPane [data-ff-skzask]', { pad: 30, extraH: 40 });
  await ev(`(() => { const b = [...document.querySelectorAll('#clPane [data-ff="skzpick"]')].find(x => x.textContent.trim() === '90R'); if (b) b.id = 'szPick90R'; return !!b; })()`);
  await realClick('#szPick90R');
  await sleep(500);
  k4 = await kids();
  ok('clicked 90R (real click): 90 Round → RTC310-90R; the question gone', JSON.stringify(k4) === JSON.stringify(['RTC310-90R', 'RTC310-6090']) && !(await asks()).length, k4);
  const l4b = await text('#clPane [data-ff-skp]');
  ok('…the line: "90 Round: 90 Round → 90R — your answer for Ridhi TABLECLOTH Change → RTC310-90R"', /90 Round: 90 Round → 90R — your answer for Ridhi TABLECLOTH Change → RTC310-90R/.test(l4b || ''), l4b);
  const kept = JSON.parse(await ev(`localStorage.getItem('sellora.ff.sizeway') || '{}'`));
  const fbw = await ev(`(window.__FB && window.__FB.writes || []).filter(p => /skusize/.test(p))`);
  ok('…remembered per brand + product type: Ridhi|TABLECLOTH|round in this browser and history/skusize', !!kept['Ridhi|TABLECLOTH|round'] && fbw.includes('history/skusize'), [Object.keys(kept), fbw]);
  await shot('sz-6-answered', '#clPane [data-ff-skgrid]', { pad: 16, extraH: 80 });

  console.log('== 5 · reloaded: remembered — never asked again for Ridhi TABLECLOTH; Change asks again ==');
  await copyFrom(5, 'RTC-148-6090', { brandName: 'Ridhi', colours: 'Teal = 310', sizes: '90 Round\n120 Round\n60x90' });
  await toStep3();
  const k5 = await kids();
  ok('after a reload: no question; 90 Round → RTC310-90R, 120 Round → RTC310-120R (the way, not one size), 60x90 → RTC310-6090', !(await asks()).length && JSON.stringify(k5) === JSON.stringify(['RTC310-90R', 'RTC310-120R', 'RTC310-6090']), [await asks(), k5]);
  await realClick('#clPane [data-ff="skzchange"]');
  await sleep(500);
  q = await asks();
  ok('Change (real click): asked again, the rows without a SKU', q.length === 1 && /^How should 90 Round be written in the SKU\?/.test(q[0]) && JSON.stringify(await kids()) === JSON.stringify(['', '', 'RTC310-6090']), [q, await kids()]);
  await realClick('#clPane [data-ff-in="skzo_round"]');
  await typeKeys('90RD');
  await realClick('#clPane [data-ff="skzother"]');
  await sleep(500);
  const k5b = await kids();
  ok('Other: typed "90RD" key by key, Use (real click) → RTC310-90RD, RTC310-120RD', JSON.stringify(k5b) === JSON.stringify(['RTC310-90RD', 'RTC310-120RD', 'RTC310-6090']), k5b);
  await shot('sz-7-other', '#clPane [data-ff-skgrid]', { pad: 16, extraH: 80 });

  console.log('== 6 · the other brand (CPC) is asked for itself ==');
  await copyFrom(6, 'CPCRV-080-12060', { brandName: 'CPC', colours: 'Indigo = 305', sizes: '90 Round' });
  await toStep3();
  q = await asks();
  ok('CPC TABLECLOTH: "How should 90 Round be written in the SKU? … asked once for CPC TABLECLOTH" — Ridhi\'s answer is not CPC\'s', q.length === 1 && /^How should 90 Round be written in the SKU\? — the Copy-from SKU CPCRV-080-12060 has no round size like it; asked once for CPC TABLECLOTH, then remembered/.test(q[0]) && JSON.stringify(await kids()) === JSON.stringify(['']), [q, await kids()]);

  console.log('== 7 · a set is its own size: the family has Ivory "Set of 2" → a new Ivory "Set of 4" is made ==');
  await copyFrom(7, 'RCDS-600-S2', { brandName: 'Ridhi', product: 'Scented Candle', material: 'Soy Wax', colours: 'Ivory = 101\nRose = 102', sizes: 'Set of 2\nSet of 4' }, 'CANDLE');
  await toStep3();
  const k7 = await kids();
  ok('step 3: Ivory Set of 4 → RCDS101-S4 (never "already in the family"), Rose Set of 2 → RCDS102-S2, Rose Set of 4 → RCDS102-S4', JSON.stringify(k7) === JSON.stringify(['RCDS101-S4', 'RCDS102-S2', 'RCDS102-S4']), k7);
  const sk7 = await Hm(`JSON.stringify(bkSkipped().map(x => x.c.colour + '|' + x.z + '|' + x.m.sku))`).then(JSON.parse);
  ok('…only Ivory Set of 2 is the family\'s (RCDS-600-S2), skipped', JSON.stringify(sk7) === JSON.stringify(['Ivory|Set of 2|RCDS-600-S2']), sk7);
  await realClick('#clPane [data-ff="check"]');
  await sleep(700);
  chk = await ev(`document.getElementById('clPane').innerText`);
  ok('Check rows (real click): "RCDS102-S4 is already a listing of ours" (CPC holds RCDS-102-S4); RCDS101-S4 and RCDS102-S2 free', /RCDS102-S4 is already a listing of ours/.test(chk) && !/RCDS101-S4 is already|RCDS102-S2 is already/.test(chk), (chk.match(/.{0,60}already a listing of ours.{0,10}/g) || []).join(' | '));
  await shot('sz-8-sets', '#clPane [data-ff-skgrid]', { pad: 16, extraH: 80 });
  // the blocks, by real clicks: Set of 2 and Set of 4 are two chips
  await Hm(`CL.step = 2; clDraw()`); await sleep(400);
  await realClick('#clPane [data-bk="mode"][data-bk-v="blocks"]');
  await sleep(400);
  const chips = await ev(`[...document.querySelectorAll('#clPane [data-bk="z"]')].map(e => e.dataset.bkK + '=' + e.textContent.replace(/\\s+/g, ' ').trim())`);
  ok('blocks on (real click): block 1 (Ivory) has two chips, "Set of 2" and "Set of 4"', chips.length >= 2 && chips.some(c => /^#2=.*Set of 2/.test(c)) && chips.some(c => /^#4=.*Set of 4/.test(c)), chips);
  await realClick('#clPane [data-bk="z"][data-bk-k="#4"]');
  await sleep(400);
  ok('the chip "Set of 4" (real click): Ivory Set of 4 → RCDS101-S4', JSON.stringify(await kids()) === '["RCDS101-S4"]', await kids());
  await realClick('#clPane [data-bk="z"][data-bk-k="#2"]');
  await sleep(400);
  const card = await ev(`(document.querySelector('#clPane .bk-block.is-open') || document.querySelector('#clPane [data-bk-card]') || {}).innerText || ''`);
  ok('the chip "Set of 2" (real click): the family\'s RCDS-600-S2 — greyed, still one row RCDS101-S4', JSON.stringify(await kids()) === '["RCDS101-S4"]' && /RCDS-600-S2/.test(card), [await kids(), card.replace(/\s+/g, ' ').slice(0, 300)]);
  await shot('sz-9-set-chips', '#clPane .bk-block.is-open', { pad: 10 });

  console.log('== 8 · the same size in two sets: napkins 20x20 Set of 4 (the family\'s) and Set of 6 ==');
  await copyFrom(8, 'RNP-700-2020S4', { brandName: 'Ridhi', product: 'Cotton Napkins', colours: 'Indigo = 700\nSage = 701', sizes: '20x20 Set of 4\n20x20 Set of 6' }, 'TABLE_NAPKIN');
  await toStep3();
  const k8 = await kids();
  ok('Indigo 20x20 Set of 4 is the family\'s (skipped); Indigo Set of 6 → RNP700-2020S6; Sage → RNP701-2020S4, RNP701-2020S6', JSON.stringify(k8) === JSON.stringify(['RNP700-2020S6', 'RNP701-2020S4', 'RNP701-2020S6']), k8);
  const pr = await ev(`[...document.querySelectorAll('#clPane [data-ff-price]')].map(e => e.dataset.ffPrice + '=' + e.parentNode.textContent.replace(/\\s+/g, ' ').trim())`);
  ok('Prices and stock: a box for each set — "20x20 Inch (Set of 4)", "20x20 Inch (Set of 6)"', JSON.stringify(pr) === JSON.stringify(['20x20 set of 4=20x20 Inch (Set of 4)', '20x20 set of 6=20x20 Inch (Set of 6)']), pr);
  await realClick('#clPane [data-ff-price="20x20 set of 6"]');
  await typeKeys('32.99');
  await sleep(700);
  const p8 = await Hm(`JSON.stringify((FF.memo.k = '', ffRows()).filter(r => !r.parent).map(r => r.sku + '=' + r.price))`).then(JSON.parse);
  ok('typed $32.99 for Set of 6 (key by key): only the Set of 6 rows take it', JSON.stringify(p8) === JSON.stringify(['RNP700-2020S6=32.99', 'RNP701-2020S4=39.99', 'RNP701-2020S6=32.99']), p8);

  console.log('== 9 · the sticky "Fill for all rows" folds when it sticks — it covers nothing ==');
  const at = () => ev(`(() => { const g = document.querySelector('#clPane [data-ff-skgrid]'), b = document.getElementById('ffFillAll'); return { y: Math.round(g.getBoundingClientRect().top + scrollY), cls: b.className, h: Math.round(b.getBoundingClientRect().height), top: Math.round(b.getBoundingClientRect().top), sy: Math.round(scrollY) }; })()`);
  await ev(`window.scrollTo(0, 0)`); await sleep(400);
  const a0 = await at();
  await ev(`window.scrollTo(0, document.querySelector('[data-ff-fapin]').getBoundingClientRect().top + scrollY + 600)`); await sleep(500);
  const a1 = await at();
  ok('scrolled past it: stuck at the top and folded to one line (≤ 44 px) — was ' + a0.h + ' px', /is-stuck/.test(a1.cls) && /is-fold/.test(a1.cls) && a1.h <= 44 && a0.h > 60 && a1.top >= 0 && a1.top < 140, [a0, a1]);
  ok('…nothing below moved when it folded (the SKUs line at the same place in the page)', a0.y === a1.y, [a0.y, a1.y]);
  const free = await ev(`(() => { const b = document.getElementById('ffFillAll').getBoundingClientRect(), x = innerWidth / 2, y = b.bottom + 12, e = document.elementFromPoint(x, y); return !!e && !document.getElementById('ffFillAll').contains(e); })()`);
  ok('…right under its line is the page, not the box', free);
  await shot('sz-10-folded', '#ffFillAll', { pad: 4, extraH: 160, view: true });
  await ev(`window.scrollTo(0, document.querySelector('[data-ff-fapin]').getBoundingClientRect().top + scrollY + 600)`); await sleep(300);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 10, y: 10 });
  const tog = await ev(`(() => { const t = document.querySelector('#ffFillAll [data-ff="faopen"]'), r = t && t.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, t: t.textContent } : null; })()`);
  ok('…its "Show ▾" button is on the folded line', tog && /Show/.test(tog.t), tog);
  if (tog) {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: tog.x, y: tog.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: tog.x, y: tog.y, button: 'left', clickCount: 1 });
    await sleep(400);
  }
  const a2 = await at();
  ok('"Show ▾" (real click): open over the rows (whole height again), "Hide ▴"; nothing below moved', /is-open/.test(a2.cls) && a2.h > 60 && a2.top >= 0 && a2.top < 140 && a2.y === a0.y && (await text('#ffFillAll [data-ff="faopen"]')) === 'Hide ▴', [a2, await text('#ffFillAll [data-ff="faopen"]')]);
  // a real click into a box inside it (opened): the keyboard in it keeps it open and in place — a key typed there stays there
  const inner = await ev(`(() => { const e = [...document.querySelectorAll('#ffFillAll input:not([type=checkbox]):not([type=file]), #ffFillAll select')].find(e => e.offsetParent && !e.closest('details:not([open])') && !e.closest('.ff-fa-h')); if (!e) return ''; e.setAttribute('data-t9', '1'); return e.tagName; })()`);
  if (inner) {
    await realClick('#ffFillAll [data-t9]');
    await sleep(500);
    const a2b = await at(), foc = await ev(`(() => { const a = document.activeElement, b = document.getElementById('ffFillAll'); return !!a && !!b && b.contains(a) && a.hasAttribute('data-t9'); })()`);
    ok('…a real click into a box inside it: it stays open at the top, the focus in that box, nothing below moved', /is-open/.test(a2b.cls) && !/is-fold/.test(a2b.cls) && a2b.top >= 0 && a2b.top < 140 && a2b.y === a0.y && foc, [a2b, foc, inner]);
  } else ok('…a box to click inside it', false, 'none');
  await realClick('#clPane [data-ff="check"]');
  await sleep(600);
  const a3 = await at();
  ok('a real click on "Check rows" below it: it folds again, and Check rows ran', /is-fold/.test(a3.cls) && !/is-open/.test(a3.cls) && a3.top >= 0 && a3.top < 140 && a3.y === a0.y && (await Hm(`!!FF.checked`)), [a3, await Hm(`!!FF.checked`)]);
  await ev(`window.scrollTo(0, 0)`); await sleep(400);
  const a4 = await at();
  ok('back at the top: unfolded in its place, no Show button', !/is-stuck|is-fold/.test(a4.cls) && a4.h === a0.h && a4.y === a0.y, [a0, a4]);

  const all = JSON.parse(await get('http://127.0.0.1:3126/__asked'));
  const sends = all.filter(x => x.method !== 'GET' || !(x.cache || x.lfix === 'get' || x.lfix === 'schema' || x.task === 'status' || x.daily));
  ok('nothing sent to Amazon: every call a GET read (cache, schema, ?lfix=get, AI status)', sends.length === 0, sends.slice(0, 5));
  ok('every real click landed on its own element — nothing covered it (the sticky \'Fill for all rows\' box folds when it sticks)', !missed.length, missed);
  ok('no page errors', !errs.length, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  console.log('PAGE ERRORS:', errs.length ? '\n' + errs.join('\n') : 'none');
  ws.close();
  stopAll();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('DRIVE FAILED', e && e.stack || e); stopAll(); process.exit(1); });
