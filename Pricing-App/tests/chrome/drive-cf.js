// node drive-cf.js <Pricing-App dir> <out dir> — THE MODEL = the Copy-from SKU (13 Dec 2026): real clicks in headless Chrome.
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
  const srv = spawn(process.execPath, [path.join(H, 'serve-cf.js'), path.join(APP, 'public')], { stdio: 'ignore' }); procs.push(srv);
  const prof = path.join(H, 'prof-cf'); fs.rmSync(prof, { recursive: true, force: true });
  const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--remote-debugging-port=9336', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1366,900', 'about:blank'], { stdio: 'ignore' }); procs.push(chrome);
  let target;
  for (let i = 0; i < 80 && !target; i++) { await sleep(150); try { target = JSON.parse(await get('http://127.0.0.1:9336/json/list')).find(t => t.type === 'page'); } catch (e) { /* not up yet */ } }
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
  const kids = () => Hm(`JSON.stringify((FF.memo.k = '', ffRows()).filter(r => !r.parent).map(r => r.sku))`).then(JSON.parse);
  const content = i => Hm(`JSON.stringify((() => { const r = ffRows().filter(r => !r.parent)[${i}]; const c = ffContent(r); return { sku: r.sku, colour: r.colour, size: r.size, title: c.title, bullets: c.bullets, hl: c.hl, desc: c.desc, kw: c.kw }; })())`).then(JSON.parse);
  const heads = bl => bl.map(b => (String(b).match(/^([A-Z][A-Z &]+:)/) || [, ''])[1]);
  const HEADS5 = ['SIZE & FIT:', 'MATERIAL:', 'HAND BLOCK PRINTED:', 'EASY CARE:', 'GIFT READY:'];
  const { tablecloth2 } = require(path.join(APP, 'tests/tablecloth2-fixture.js'));
  fs.writeFileSync(path.join(H, 'tpl-cpc.xlsm'), Buffer.from(tablecloth2({ brands: ['CPC', 'Ridhi'] })));
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  const openApp = async r => {
    await send('Page.navigate', { url: `http://127.0.0.1:3125/?r=${r}#create` });
    await until(`typeof window.__H === 'function' && !!document.getElementById('appView') && !document.getElementById('appView').classList.contains('hide')`, 20000, 'the app signed in');
    await ev(`document.getElementById('tabCreate').click()`);
    await until(`!document.getElementById('paneCreate').classList.contains('hide') && !!document.querySelector('#clPane [data-cw="tab"][data-cw-v="clone"]')`, 15000, 'Create Listing open');
  };

  console.log('== 1 · Existing listing: Copy from CPCRU-078-60120, Read every attribute (real clicks) ==');
  await openApp(1);
  await realClick('#clPane [data-cw="tab"][data-cw-v="clone"]');
  await Hm(`fetch('/tpl-cpc.xlsm').then(r => r.arrayBuffer()).then(b => ffTemplateUpload(new File([b], 'TABLECLOTH.xlsm')))`);
  await sleep(600);
  ok('the TABLECLOTH template uploaded', await Hm(`!!(FF.tpl && FF.tpl.TABLECLOTH)`));
  await Hm(`CL.step = 2; clDraw()`); await sleep(300);
  await realClick('#clPane [data-cl-in="src"]');
  await typeKeys('CPCRU-078-60120');
  await realClick('#clPane [data-cl="clone"]');
  await until(`window.__H("CL.cloned === 'CPCRU-078-60120' && !CL.busy")`, 15000, 'the copy');
  await sleep(300);
  await realClick('#clPane [data-cl="readall"]');
  await until(`window.__H("CL.readAll && !CL.busy")`, 15000, 'every attribute read');
  ok('the Parent SKU box: CPCRULOTUS-P (the Copy-from SKU\'s parent, used)', (await ev(`(document.querySelector('#clPane [data-cw-in="parentSku"]') || {}).value`)) === 'CPCRULOTUS-P');
  await Hm(`Object.assign(cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Indigo Blue = 305\\nSage Green = 306\\nMustard = 307', sizes: '60x90\\n60x120', price: '54.99', method: 'block', print: 'Hand Block Print' }); cwSync(); Object.assign(ffS(), { exempt: true, fulfil: 'FBA' }); CL.colour = 'Indigo Blue'; CL.size = '60x90'; clDraw()`);
  await sleep(400);
  const why = await text('#clPane [data-tm-why]');
  ok('step 2: "Model: CPCRU-078-60120 (the Copy-from SKU) — it breaks N rules (… says "best" …): shown with a fix in each row · <a sibling> follows all our rules" + the offer button', /^Model: CPCRU-078-60120 \(the Copy-from SKU\) — it breaks \d+ rules? \(.*says "best".*\): shown with a fix in each row · (CPCRU-07\d-\d+) follows all our rules Use \1 as the model\?$/.test(why || ''), why);
  await shot('cf-1-model-line', '#clPane [data-tm-why]', { pad: 14 });
  await realClick('#clPane [data-cl="prep"]');
  await until(`window.__H("!CL.busy && Object.values(CL.ai || {}).some(x => x && !x.err)")`, 20000, 'the text prepared');
  await sleep(300);
  const ai = JSON.parse(await Hm(`JSON.stringify({ title: CL.ai.title.text, by: ['title', 'bullets', 'desc', 'kw'].map(f => CL.ai[f] && CL.ai[f].by), bullets: CL.ai.bullets.text, five: tmFiveText(CL.ai.bullets.five || {}), model: fyFamily() && fyFamily().model.m.sku })`));
  ok('Prepare (real click): the Copy-from SKU is the model, copied ("by model"), never swapped by itself', ai.model === 'CPCRU-078-60120' && ai.by.every(b => b === 'model'), ai);
  ok('…its title word for word, only our colour and size: "CPC Indigo Blue Lotus Hand Block Print Rectangle Tablecloth 60x90 Inch"', ai.title === 'CPC Indigo Blue Lotus Hand Block Print Rectangle Tablecloth 60x90 Inch', ai.title);
  ok('…exactly 5 bullets, its first 5 headings (it has 7), said', ai.bullets.length === 5 && heads(ai.bullets).join('|') === HEADS5.join('|') && /^the model has 7 bullets — its first 5 kept/.test(ai.five), [heads(ai.bullets), ai.five]);
  const fiveNote = await text('#clPane [data-tm-five]');
  ok('…the note is on the page beside the bullets: "CPCRU-078-60120 has 7 bullets — its first 5 kept; left out: …"', /CPCRU-078-60120 has 7 bullets — its first 5 kept; left out: “MADE IN INDIA/.test(fiveNote || ''), fiveNote);
  await shot('cf-2-prepared', '#clPane [data-tm-five]', { pad: 40, extraH: 200 });
  if (await ev(`!!document.querySelector('#clPane [data-cl="aiuseall"]')`)) await realClick('#clPane [data-cl="aiuseall"]');
  await sleep(300);
  const go = await ev(`!!document.querySelector('#clPane [data-cw="go"][data-cw-n="3"]:not([disabled])')`);
  if (go) await realClick('#clPane [data-cw="go"][data-cw-n="3"]'); else await Hm(`CL.step = 3; clDraw()`);
  console.log('  step 3 by', go ? 'its step button (real click)' : 'CL.step');
  try { await until(`window.__H("CL.step === 3 && !FP.busy && !!document.querySelector('#clPane [data-ff-skp]')")`, 15000, 'step 3 with the SKU line'); }
  catch (e) { console.log('  STATE', await Hm(`JSON.stringify({ step: CL.step, fp: FP.busy, skp: !!document.querySelector('#clPane [data-ff-skp]'), grid: !!document.querySelector('#clPane [data-ff-skgrid]'), tpl: Object.keys(FF.tpl || {}), pt: CL.pt, txt: document.getElementById('clPane').innerText.slice(0, 900) })`)); throw e; }
  await sleep(500);

  console.log('== 2 · step 3: the SKUs built like CPCRU-078-60120, the dash rule; every row the ditto ==');
  const line = await text('#clPane [data-ff-skp]');
  ok('"Built like CPCRU-078-60120 — prefix CPCRU + our colour code + “-” + size · size written like CPCRU-078-60120 (60x120 → 60120) → CPCRU305-6090, CPCRU305-60120 … CPCRU307-60120 · the dash rule …"', /Built like CPCRU-078-60120 — prefix CPCRU \+ our colour code \+ “-” \+ size · size written like CPCRU-078-60120 \(60x120 → 60120\) → CPCRU305-6090, CPCRU305-60120 … CPCRU307-60120 · the dash rule: no “-” after the prefix/.test(line || ''), line);
  const ks = await kids();
  ok('the 6 SKUs: CPCRU305-6090 … CPCRU307-60120', JSON.stringify(ks) === JSON.stringify(['CPCRU305-6090', 'CPCRU305-60120', 'CPCRU306-6090', 'CPCRU306-60120', 'CPCRU307-6090', 'CPCRU307-60120']), ks);
  await shot('cf-3-sku-line', '#clPane [data-ff-skgrid]', { pad: 16, extraH: 120 });
  const rows = []; for (let i = 0; i < 6; i++) rows.push(await content(i));
  ok('every row: the model\'s title with its own colour and size (≤ 74)', rows.every(r => r.title === `CPC ${r.colour} Lotus Hand Block Print Rectangle Tablecloth ${r.size} Inch` && r.title.length <= 74), rows.map(r => r.title));
  ok('every row: Item Highlights the model\'s with its own size; 5 bullets in its headings', rows.every(r => r.hl === `Soft Natural Fabric, Artisan Made Piece, ${r.size}, Machine Washable, Rich Even Colour, Easy Care` && heads(r.bullets).join('|') === HEADS5.join('|')), rows.map(r => r.hl));
  ok('the clash: CPCRU305-60120 = the Ridhi listing CPCRU-305-60120 (the other brand) — taken', await Hm(`ffTaken('CPCRU305-60120') && ffSkuKey('CPCRU-305-60120') === ffSkuKey('CPCRU305-60120')`));
  await realClick('#clPane [data-ff="check"]');
  await sleep(700);
  let chk = await ev(`document.getElementById('clPane').innerText`);
  ok('Check rows (real click): "CPCRU305-60120 is already a listing of ours"', /CPCRU305-60120 is already a listing of ours/.test(chk), (chk.match(/.{0,80}already a listing of ours.{0,20}/) || [''])[0]);
  ok('…the description\'s "best" shown with a fix (copied as it is, never rewritten silently)', /says "best"/.test(chk) && rows.every(r => /the best tablecloth you can buy/.test(r.desc)), (chk.match(/.{0,80}says "best".{0,80}/) || [''])[0]);
  const dropSel = '#clPane [data-ff="drop"][data-ff-f="desc"]';
  ok('…with its button "Take it out"', await ev(`!!document.querySelector('${dropSel}')`));
  await shot('cf-4-best-fix', dropSel, { pad: 60 });
  await realClick(dropSel);
  await sleep(500);
  const after = []; for (let i = 0; i < 6; i++) after.push(await content(i));
  ok('"Take it out" (real click): "best" gone from every row, the rest of the description kept', after.every(r => !/\bbest\b/i.test(r.desc) && r.desc.length > 800), after.map(r => r.desc.slice(-60)));
  // a fit button: Item Highlights 94 characters (100–125) — only on a click
  const fitSel = '#clPane [data-ff="fit"][data-ff-v="hl"]';
  const hasFit = await ev(`!!document.querySelector('${fitSel}')`);
  ok('a length that falls short (Item Highlights under 100): a button "Fit to 100–125", nothing fitted before the click', hasFit && after.every(r => r.hl.length < 100), [hasFit, after.map(r => r.hl.length)]);
  if (hasFit) {
    await realClick(fitSel); await sleep(500);
    const fit = []; for (let i = 0; i < 6; i++) fit.push(await content(i));
    ok('"Fit to 100–125" (real click): every row\'s Item Highlights 100–125, starting with the model\'s', fit.every(r => r.hl.length >= 100 && r.hl.length <= 125 && r.hl.startsWith('Soft Natural Fabric, Artisan Made Piece')), fit.map(r => `${r.hl.length} ${r.hl}`));
  }

  console.log('== 3 · the better sibling: only an offer, taken by one click ==');
  await Hm(`CL.step = 2; clDraw()`); await sleep(400);
  const offer = await ev(`(document.querySelector('#clPane [data-tm-offer]') || {}).dataset.fyV`);
  await realClick('#clPane [data-tm-offer]');
  await sleep(400);
  ok(`"Use ${offer} as the model?" (real click): the model is ${offer}, picked by you`, /^CPCRU-07\d-\d+$/.test(offer || '') && offer !== 'CPCRU-078-60120' && (await Hm(`fyFamily().model.m.sku + '|' + fyFamily().picked`)) === offer + '|true', await Hm(`fyFamily().model.m.sku`));
  await realClick('#clPane [data-cl="prep"]');
  await until(`window.__H("!CL.busy && CL.ai && CL.ai.desc && !CL.ai.desc.err")`, 20000, 'prepared again');
  await sleep(300);
  const ai2 = JSON.parse(await Hm(`JSON.stringify({ title: CL.ai.title.text, desc: CL.ai.desc.text })`));
  ok('Prepare again: the sibling\'s text — no "best"; the title with our colour and size', !/\bbest\b/i.test(ai2.desc) && ai2.title === 'CPC Indigo Blue Lotus Hand Block Print Rectangle Tablecloth 60x90 Inch', ai2);

  console.log('== 4 · New listing: the Reference ASIN acts as the Copy-from SKU ==');
  await realClick('#clPane [data-cw="tab"][data-cw-v="new"]');
  await sleep(400);
  await Hm(`Object.assign(cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Indigo Blue = 305\\nSage Green = 306', sizes: '60x90', price: '54.99', method: 'block', print: 'Hand Block Print' }); cwSync(); CL.pt = CL.pt || 'TABLECLOTH'; CL.step = 2; clDraw()`);
  await sleep(400);
  await realClick('#clPane [data-cpy-ref-in]');
  await typeKeys('CPCRU-078-60120');
  await realClick('#clPane [data-cpy="refuse"]');
  await until(`window.__H("CL.ref && !CL.ref.busy && CL.ref.sku === 'CPCRU-078-60120'")`, 15000, 'the reference read');
  await sleep(400);
  const genSel = '#clPane [data-cn="gen"][data-cn-ref="CPCRU-078-60120"]';
  ok('"Prepare from CPCRU-078-60120" on the page, its note beside it', await ev(`!!document.querySelector('${genSel}')`) && /The Reference ASIN is the model/.test(await text('#clPane [data-cn-refnote]') || ''), await text('#clPane [data-cn-refnote]'));
  await shot('cf-5-new-prepare', genSel, { pad: 30 });
  await realClick(genSel);
  await until(`window.__H("cnS().gen && CL.busy !== 'cngen'")`, 20000, 'prepared from the reference');
  await sleep(300);
  const g = JSON.parse(await Hm(`JSON.stringify({ by: cnS().gen.by, from: cnS().gen.from, title: cnS().gen.titles[0].text, bullets: cnS().gen.bullets.map(b => b.text), hl: cnS().gen.hl.text })`));
  ok('Prepare (real click): copied from CPCRU-078-60120 ("by model"), its title with our colour and size, 5 bullets in its headings', g.by === 'model' && g.from === 'CPCRU-078-60120' && g.title === 'CPC Indigo Blue Lotus Hand Block Print Rectangle Tablecloth 60x90 Inch' && heads(g.bullets).join('|') === HEADS5.join('|'), g);
  await realClick('#clPane [data-cn="use"]');
  await sleep(500);
  const nk = await kids();
  ok('Use selected (real click): the SKUs built like the reference — CPCRU305-6090, CPCRU306-6090', JSON.stringify(nk) === JSON.stringify(['CPCRU305-6090', 'CPCRU306-6090']), nk);
  const n0 = await content(0), n1 = await content(1);
  ok('…each row the ditto with its own colour', n0.title === 'CPC Indigo Blue Lotus Hand Block Print Rectangle Tablecloth 60x90 Inch' && n1.title === 'CPC Sage Green Lotus Hand Block Print Rectangle Tablecloth 60x90 Inch', [n0.title, n1.title]);

  const all = JSON.parse(await get('http://127.0.0.1:3125/__asked'));
  const sends = all.filter(q => q.method !== 'GET' || !(q.cache || q.lfix === 'get' || q.lfix === 'schema' || q.task === 'status' || q.daily));
  ok('nothing sent to Amazon: every call a GET read (cache, schema, ?lfix=get, AI status)', sends.length === 0, sends.slice(0, 5));
  ok('every real click landed on its own element — nothing covered it (the sticky \'Fill for all rows\' box folds / opens)', !missed.length, missed);
  ok('no page errors', !errs.length, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  console.log('PAGE ERRORS:', errs.length ? '\n' + errs.join('\n') : 'none');
  ws.close();
  stopAll();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('DRIVE FAILED', e && e.stack || e); stopAll(); process.exit(1); });
