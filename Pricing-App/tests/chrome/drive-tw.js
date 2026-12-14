// node drive-tw.js <Pricing-App dir> <out dir> — copied values in the template's words, every red line's box, the family's SKU pattern: real clicks in headless Chrome.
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
  const srv = spawn(process.execPath, [path.join(H, 'serve-tw.js'), path.join(APP, 'public')], { stdio: 'ignore' }); procs.push(srv);
  const prof = path.join(H, 'prof-tw'); fs.rmSync(prof, { recursive: true, force: true });
  const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--remote-debugging-port=9335', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1366,900', 'about:blank'], { stdio: 'ignore' }); procs.push(chrome);
  let target;
  for (let i = 0; i < 80 && !target; i++) { await sleep(150); try { target = JSON.parse(await get('http://127.0.0.1:9335/json/list')).find(t => t.type === 'page'); } catch (e) { /* not up yet */ } }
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
  // a REAL click: the mouse pressed and released at the element's centre (Chrome's own events: mousedown, focus, mouseup, click)
  // (14 Dec 2026) a click whose element is covered or clipped (the sticky 'Fill for all rows' box) is a failure — never worked around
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
  const text = sel => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; })()`);
  const kids = () => Hm(`JSON.stringify(ffRows().filter(r => !r.parent).map(r => r.sku))`).then(JSON.parse);
  const SHIP = 'merchant_shipping_group[marketplace_id=ATVPDKIKX0DER]#1.value', SKIP = 'skip_offer[marketplace_id=ATVPDKIKX0DER]#1.value';
  const cell = (i, name) => Hm(`(() => { const t = FF.tpl.TOTE_BAG, rows = ffRows().filter(r => !r.parent), c = ffCells(rows[${i}], t, ffAttrPlain(), ffParentOf(ffRows())); return c[t.cols.findIndex(x => x.name === ${JSON.stringify(name)})]; })()`);
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  // the TOTE_BAG template: Amazon's real columns, its Shipping Template list as Ridhi's account has it
  const { tablecloth2 } = require(path.join(APP, 'tests/tablecloth2-fixture.js'));
  fs.writeFileSync(path.join(H, 'tpl-tote.xlsm'), Buffer.from(tablecloth2({ pt: 'TOTE_BAG', brands: ['Ridhi'], valid: { 'item_type_keyword[marketplace_id=ATVPDKIKX0DER]#1.value': ['Clothing, Shoes & Jewelry > Women > Handbags & Wallets > Totes (tote-bags)'], [SHIP]: ['Migrated Template', 'Prime Shipping', 'RIDHI shipping', 'SMOOTH', 'US Template'] } })));

  const openCopy = async r => {
    await send('Page.navigate', { url: `http://127.0.0.1:3124/?r=${r}#create` });
    await until(`typeof window.__H === 'function' && !!document.getElementById('appView') && !document.getElementById('appView').classList.contains('hide')`, 20000, 'the app signed in');
    await ev(`document.getElementById('tabCreate').click()`);
    await until(`!document.getElementById('paneCreate').classList.contains('hide') && !!document.querySelector('#clPane [data-cw="tab"][data-cw-v="clone"]')`, 15000, 'Create Listing open');
    await realClick('#clPane [data-cw="tab"][data-cw-v="clone"]');
    await Hm(`fetch('/tpl-tote.xlsm').then(r => r.arrayBuffer()).then(b => ffTemplateUpload(new File([b], 'TOTE_BAG.xlsm')))`);
    await sleep(600);
    await Hm(`CL.step = 2; clDraw()`); await sleep(300);
    await realClick('#clPane [data-cl-in="src"]');
    await typeKeys('R-TBG-508');
    await realClick('#clPane [data-cl="clone"]');
    await until(`window.__H("CL.cloned === 'R-TBG-508' && !CL.busy")`, 15000, 'the copy');
    await sleep(300);
    await realClick('#clPane [data-cl="readall"]');
    await until(`window.__H("CL.readAll && !CL.busy")`, 15000, 'every attribute read');
    await Hm(`Object.assign(cwWb(), { brandName: 'Ridhi', product: 'Tote Bag', material: '100% Cotton', colours: 'Sage = 566\\nCoral = 567\\nIvory = 568', sizes: '16x18\\n15x17', price: '24.99' }); cwSync(); Object.assign(ffS(), { exempt: true, fulfil: 'FBA' }); clDraw()`);
    await sleep(300);
    // Step 2 as a person does it: the new colour and size, then "✨ Prepare the text" (the copied text with our colour swapped), "Use all"
    await Hm(`CL.colour = 'Sage'; CL.size = '16x18'; clDraw()`); await sleep(300);
    await realClick('#clPane [data-cl="prep"]');
    await until(`window.__H("!CL.busy && Object.values(CL.ai || {}).some(x => x && !x.err)")`, 20000, 'the text prepared');
    await sleep(300);
    if (await ev(`!!document.querySelector('#clPane [data-cl="aiuseall"]')`)) await realClick('#clPane [data-cl="aiuseall"]');
    await sleep(300);
    const go = await ev(`!!document.querySelector('#clPane [data-cw="go"][data-cw-n="3"]:not([disabled])')`);
    if (go) await realClick('#clPane [data-cw="go"][data-cw-n="3"]'); else await Hm(`CL.step = 3; clDraw()`);
    console.log('  step 3 by', go ? 'its step button (real click)' : 'CL.step');
    await until(`window.__H("CL.step === 3 && !FP.busy && !!document.querySelector('#clPane [data-ff-skp]')")`, 15000, 'step 3 with the pattern line');
    await sleep(500);
  };

  console.log('== 1 · Existing listing: R-TBG-508 copied, every attribute read from Amazon (real clicks) ==');
  await openCopy(1);
  ok('the copy holds Amazon\'s internal values (Skip Offer false, legacy-template-id)', await Hm(`CL.attrs.skip_offer[0].value === false && CL.attrs.merchant_shipping_group[0].value === 'legacy-template-id'`));
  const line = await text('#clPane [data-ff-skp]');
  ok('"Built like R-TBG-508 — a running number in the family\'s form: R-TBG-### (last R-TBG-508; 6 of 6 children) → new: R-TBG-509, R-TBG-511 … R-TBG-515" (R-TBG-510 is a CPC listing: skipped)', /Built like R-TBG-508 — a running number in the family's form: R-TBG-### \(last R-TBG-508; 6 of 6 children\) → new: R-TBG-509, R-TBG-511 … R-TBG-515/.test(line || ''), line);
  ok('the rows: R-TBG-509, 511, 512, 513, 514, 515 — the dash kept, both brands checked', JSON.stringify(await kids()) === JSON.stringify(['R-TBG-509', 'R-TBG-511', 'R-TBG-512', 'R-TBG-513', 'R-TBG-514', 'R-TBG-515']), await kids());
  await shot('1-family-pattern', '#clPane [data-ff-skgrid]', { pad: 16, extraH: 220 });
  ok('Skip Offer in the file: No (Amazon\'s false) · Shipping Template: empty (legacy-template-id never copied)', (await cell(0, SKIP)) === 'No' && (await cell(0, SHIP)) === '', [await cell(0, SKIP), await cell(0, SHIP)]);

  console.log('== 2 · Check rows → the red Shipping Template line → "Go to the box" → pick RIDHI shipping ==');
  await realClick('#clPane [data-ff="check"]');
  await sleep(500);
  const redLine = await ev(`(() => { const li = [...document.querySelectorAll('#clPane .ff-list li')].find(l => /legacy-template-id/.test(l.textContent)); return li ? li.textContent.replace(/\\s+/g, ' ').trim() : null; })()`);
  ok('the red line: "Shipping Template (US): the copied listing\'s "legacy-template-id" is Amazon\'s own id … — choose one in "Fill for all rows"" + Go to the box', /Shipping Template \(US\): the copied listing's "legacy-template-id" is Amazon's own id, not one of the template's values — choose one in "Fill for all rows".*Go to the box/.test(redLine || ''), redLine);
  ok('every red line has a box (ffNoBox: none)', (await Hm(`ffNoBox().length`)) === 0, await Hm(`JSON.stringify(ffNoBox().map(e => e.msg))`));
  const goBoxes = await ev(`document.querySelectorAll('#clPane .ff-list [data-ff="gobox"]').length`);
  console.log('  red lines with "Go to the box":', goBoxes);
  await shot('2-red-line-go-to-box', '#clPane .ff-list', { pad: 8, maxH: 900 });
  await ev(`(() => { const li = [...document.querySelectorAll('#clPane .ff-list li')].find(l => /legacy-template-id/.test(l.textContent)); li.querySelector('[data-ff="gobox"]').setAttribute('data-t', 'go'); })()`);
  await realClick('#clPane .ff-list [data-t="go"]');
  await sleep(400);
  ok('"Go to the box": the Shipping Template box has the focus, its list open', await ev(`document.activeElement && document.activeElement.dataset.ffCombo === ${JSON.stringify(SHIP)}`) && await ev(`(document.getElementById('ffComboPop') || {}).style && document.getElementById('ffComboPop').style.display === 'block'`),
    await ev(`document.activeElement && document.activeElement.outerHTML.slice(0, 160)`));
  const note = await text(`#clPane [data-ff-fa="${SHIP}"]`);
  ok('…its note: "The copied listing has “legacy-template-id” — Amazon\'s own id, not one of these: choose one (remembered for Ridhi tote bags)"', /The copied listing has “legacy-template-id” — Amazon's own id, not one of these: choose one \(remembered for Ridhi tote bags\)/.test(note || ''), note);
  const opts = await ev(`[...document.querySelectorAll('#ffComboPop [data-ff-co]')].map(o => o.textContent)`);
  ok('…the list: the template\'s five Shipping Templates', JSON.stringify(opts) === JSON.stringify(['Migrated Template', 'Prime Shipping', 'RIDHI shipping', 'SMOOTH', 'US Template']), opts);
  await shot('3-shipping-box-open', '#clPane .ff-fillall', { pad: 6, maxH: 1100, extraH: 160 });
  await ev(`[...document.querySelectorAll('#ffComboPop [data-ff-co]')].find(o => o.textContent === 'RIDHI shipping').setAttribute('data-t', 'ridhi')`);
  await realClick('#ffComboPop [data-t="ridhi"]');
  await sleep(500);
  ok('picked by a click: every row\'s Shipping Template is RIDHI shipping', (await cell(0, SHIP)) === 'RIDHI shipping' && (await cell(5, SHIP)) === 'RIDHI shipping');
  ok('…remembered in this browser for Ridhi + TOTE_BAG', /RIDHI shipping/.test(await ev(`localStorage.getItem('sellora.tpw.picks') || ''`)) && /Ridhi\|TOTE_BAG\|merchant_shipping_group#1\.value\|legacy-template-id/.test(await ev(`localStorage.getItem('sellora.tpw.picks') || ''`)));

  console.log('== 3 · Skip Offer has its box: "No", copied “false” → No ==');
  const open = await ev(`!!document.querySelector('#clPane details.ff-fa-auto[open]')`);
  if (!open) await realClick('#clPane details.ff-fa-auto > summary');
  await sleep(300);
  const sk = await ev(`(() => { const e = document.querySelector('#clPane [data-ff-fa="${SKIP}"]'); return e ? { t: e.textContent.replace(/\\s+/g, ' ').trim(), v: (e.querySelector('input') || {}).value } : null; })()`);
  ok('Filled automatically · Skip Offer: "No", "copied “false” → No"', sk && sk.v === 'No' && /copied “false” → No/.test(sk.t), sk);
  await shot('4-skip-offer', `#clPane [data-ff-fa="${SKIP}"]`, { pad: 40, extraH: 40 });

  console.log('== 4 · the rest filled → Check rows: no red ==');
  // what still needs the person (package sizes, Style / Pattern …): the first allowed value / 1 — not part of this check
  await Hm(`(() => { const t = FF.tpl.TOTE_BAG, S = ffFaSplit(ffFillCols(t, ffRows())); S.need.forEach(e => { if (e.bySize) { ffS().bySize[e.col.name] = ffS().bySize[e.col.name] || {}; Object.keys(e.sizes).forEach(z => { ffS().bySize[e.col.name][z] = '2'; }); } else if (!ffS().fills[e.col.name]) ffS().fills[e.col.name] = e.col.valid && e.col.valid.length ? e.col.valid[0] : '1'; }); FF.memo.k = ''; ffRedraw(); })()`);
  await sleep(300);
  for (let i = 0; i < 3; i++) {
    await realClick('#clPane [data-ff="check"]'); await sleep(500);
    const left = await Hm(`JSON.stringify(FF.checked.errs.filter(e => e.col && FF.tpl.TOTE_BAG.cols.some(c => c.name === e.col)).map(e => e.col))`);
    if (left === '[]') break;
    await Hm(`(() => { FF.checked.errs.forEach(e => { const c = FF.tpl.TOTE_BAG.cols.find(x => x.name === e.col); if (c && !ffS().fills[c.name]) ffS().fills[c.name] = c.valid && c.valid.length ? c.valid[0] : '1'; }); FF.memo.k = ''; ffRedraw(); })()`);
  }
  const sum = await text('#clPane [data-ff-sum]');
  const errsLeft = await Hm(`JSON.stringify(FF.checked.errs.map(e => e.msg))`);
  ok('Check rows (a real click): ✓ No errors', /✓ No errors/.test(sum || ''), [sum, errsLeft]);
  ok('…the Shipping Template, Skip Offer and the units are not among any red line', !/legacy-template-id|Skip Offer|"false"|pounds/.test(errsLeft), errsLeft);
  await shot('5-check-rows', '#clPane [data-ff-sum]', { pad: 30, extraH: 30 });

  console.log('== 5 · next time (the page opened again): RIDHI shipping, "as chosen last time", changeable ==');
  await openCopy(2);
  ok('the Shipping Template is RIDHI shipping by itself', (await cell(0, SHIP)) === 'RIDHI shipping', await cell(0, SHIP));
  if (!(await ev(`!!document.querySelector('#clPane details.ff-fa-auto[open]')`))) await realClick('#clPane details.ff-fa-auto > summary');
  await sleep(300);
  const again = await text(`#clPane [data-ff-fa="${SHIP}"]`);
  ok('…its box says "as chosen last time"', /as chosen last time/.test(again || ''), again);
  await shot('6-as-chosen-last-time', `#clPane [data-ff-fa="${SHIP}"]`, { pad: 40, extraH: 30 });
  await realClick(`#clPane [data-ff-combo="${SHIP}"]`);
  await sleep(300);
  await ev(`[...document.querySelectorAll('#ffComboPop [data-ff-co]')].find(o => o.textContent === 'SMOOTH').setAttribute('data-t', 'smooth')`);
  await realClick('#ffComboPop [data-t="smooth"]');
  await sleep(400);
  ok('changed by a click to SMOOTH: the rows and the memory', (await cell(0, SHIP)) === 'SMOOTH' && /"v":"SMOOTH"/.test(await ev(`localStorage.getItem('sellora.tpw.picks') || ''`)));

  const all = JSON.parse(await get('http://127.0.0.1:3124/__asked'));
  const sends = all.filter(q => !(q.cache || q.lfix === 'get' || q.lfix === 'schema' || q.task === 'status' || q.daily));
  ok('nothing sent to Amazon: every call a read', sends.length === 0, sends);
  ok('every real click landed on its own element — nothing covered it (the sticky \'Fill for all rows\' box folds / opens)', !missed.length, missed);
  ok('no page errors', !errs.length, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  console.log('PAGE ERRORS:', errs.length ? '\n' + errs.join('\n') : 'none');
  ws.close();
  stopAll();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('DRIVE FAILED', e && e.stack || e); stopAll(); process.exit(1); });
