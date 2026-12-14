// node drive-type.js <Pricing-App dir> <out dir> — REAL TYPING in Create Listing (CDP key events, one key at a time): focus kept, no jump, one redraw when typing stops; real clicks in headless Chrome.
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
  const srv = spawn(process.execPath, [path.join(H, 'serve-fp.js'), path.join(APP, 'public')], { stdio: 'ignore' }); procs.push(srv);
  const prof = path.join(H, 'prof-type'); fs.rmSync(prof, { recursive: true, force: true });   // its own profile: the driver before it may still be closing its Chrome (EPERM on Windows)
  const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--remote-debugging-port=9334', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1366,900', 'about:blank'], { stdio: 'ignore' }); procs.push(chrome);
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

  // ===== REAL TYPING in Create Listing (12 Dec 2026): CDP key events, one key at a time =====
  const key = async (k, extra) => { await send('Input.dispatchKeyEvent', Object.assign({ type: 'keyDown', key: k, text: k.length === 1 ? k : undefined, unmodifiedText: k.length === 1 ? k : undefined }, extra || {})); await send('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp', key: k }, extra || {})); };
  const tab = () => key('Tab', { code: 'Tab', windowsVirtualKeyCode: 9 });
  const st = sel => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); const a = document.activeElement; return { has: !!e, focus: !!e && a === e, value: e ? e.value : null, scrollY: Math.round(scrollY), top: e ? Math.round(e.getBoundingClientRect().top) : null, active: a ? a.tagName + JSON.stringify(a.dataset || {}).slice(0, 80) : '' }; })()`);
  const draws = () => ev(`(() => { const d = Object.getOwnPropertyDescriptor(Element.prototype, 'outerHTML'); if (!window.__n) { window.__n = { box: 0 }; Object.defineProperty(Element.prototype, 'outerHTML', { configurable: true, get() { return d.get.call(this); }, set(v) { if (this.id === 'ffBox') window.__n.box++; d.set.call(this, v); } }); } window.__n.box = 0; return true; })()`);
  const prep = async sel => {
    await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: 'center' }); e.focus(); e.select && e.select(); })()`);
    await key('Delete', { code: 'Delete', windowsVirtualKeyCode: 46 });           // emptied as a person does (selected, Delete)
    await sleep(1400);                                                                 // its own draw done
    await ev(`document.querySelector(${JSON.stringify(sel)}).focus()`);
    await draws();
  };
  // type "123.77" key by key; mid: an extra draw from the page (a read finishing) at that key
  const typeTest = async (name, sel, gap, mid) => {
    await prep(sel);
    const s0 = await st(sel), seen = [];
    let i = 0;
    for (const ch of '123.77') {
      if (mid && i === 2) await ev(mid);
      await key(ch); await sleep(gap); i++;
      const s = await st(sel); seen.push(s.focus ? 'F' : 'lost');
    }
    const s1 = await st(sel);
    await sleep(1500);                                                                 // typing stopped: the rest drawn once
    const s2 = await st(sel), n = await ev('window.__n.box');
    ok(`${name}: typed "123.77" key by key (${gap} ms a key) — focus stays (${seen.join(' ')}), value 123.77, no scroll, the box does not move`,
      seen.every(x => x === 'F') && s1.value === '123.77' && s2.focus && s2.value === '123.77' && s2.scrollY === s0.scrollY && Math.abs(s2.top - s0.top) <= 1,
      { s0, s1, s2, seen });
    return { s0, s2, n };
  };

  console.log('== new listing: Green = 709, Blue = 310 × 60x60, 60x90 → step 3 ==');
  await open(1, 'new');
  await Hm(`Object.assign(cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Green = 709\\nBlue = 310', sizes: '60x60\\n60x90', price: '39.99', design: 'Marigold', method: 'block' }); cwSync(); CL.step = 2; clDraw();`);
  await sleep(300);
  await clickSel('#clPane [data-cn="rules"]');
  await until(`!!document.querySelector('#clPane [data-cn="use"]')`, 15000, 'Prepare from our rules');
  await clickSel('#clPane [data-cn="use"]');
  await sleep(500);
  await Hm(`CL.step = 3; Object.assign(ffS(), { exempt: true, fulfil: 'FBA', parentSku: 'RTC-TYPE-P' }); clDraw();`);
  await sleep(1500);
  const L = 'item_package_dimensions[marketplace_id=ATVPDKIKX0DER]#1.length.value';
  const fill1 = await ev(`(() => { const e = [...document.querySelectorAll('#clPane input[data-ff-fill]')].find(e => e.type !== 'checkbox' && !e.dataset.ffCombo && e.offsetParent); return e ? e.dataset.ffFill : ''; })()`);
  const cell = await ev(`(() => { const e = document.querySelector('#clPane input[data-ff-cell][data-ff-f="price"]'); return e ? e.dataset.ffCell : ''; })()`);

  await typeTest('"Prices and stock": the 60x60 price', '#clPane [data-ff-price="60x60"]', 700);
  const q = await typeTest('"Prices and stock": a quick typist (120 ms a key)', '#clPane [data-ff-price="60x90"]', 120);
  ok('…the rest (rows, checks, counts) drawn when typing stopped — once for the 6 keys, not once per key', q.n === 1, q.n);
  await typeTest('a measurement box: Item Package Length 60x60', `#clPane [data-ff-fz="${L}|60x60"]`, 700);
  const last = await typeTest('a measurement box: Item Package Length 60x90 — the LAST empty size (it became complete while typing)', `#clPane [data-ff-fz="${L}|60x90"]`, 700);
  ok('…still in "needs you" while typed in (not moved into the closed "Filled automatically")', await ev(`!document.querySelector('#clPane [data-ff-fz="${L}|60x90"]').closest('details')`));
  await tab(); await sleep(800);
  ok('…left with Tab: focus on the next box, the page did not jump to the top', await ev(`(() => { const a = document.activeElement; return !!a && a !== document.body && a.tagName === 'INPUT'; })()`) && Math.abs((await ev('Math.round(scrollY)')) - last.s2.scrollY) < 400,
    await ev(`(document.activeElement || {}).tagName + ' ' + Math.round(scrollY)`));
  const vis = `e => e.offsetParent && !e.closest('details:not([open])')`;
  // the one-value boxes are in "Filled automatically — check or change": opened by a click, as a person does
  await ev(`(() => { const d = [...document.querySelectorAll('#clPane details[data-ff-open]')].find(d => /Filled automatically/.test((d.querySelector('summary') || {}).textContent || '')); if (d && !d.open) d.querySelector('summary').click(); return !!d; })()`);
  await sleep(500);
  const fillNow = await ev(`(() => { const e = [...document.querySelectorAll('#clPane input[data-ff-fill]')].filter(${vis}).find(e => e.type !== 'checkbox' && !e.dataset.ffCombo); return e ? e.dataset.ffFill : ''; })()`);
  if (fillNow) await typeTest('"Fill for all rows": a one-value box', `#clPane input[data-ff-fill="${fillNow}"]`, 700);
  else ok('"Fill for all rows": a one-value box is on the page', false, 'none');
  if (cell) await typeTest("a row's own box (price)", `#clPane input[data-ff-cell="${cell}"][data-ff-f="price"]`, 700);
  else ok("a row's own box is on the page", false, 'none');
  await typeTest('a read finishing while typing (the whole page drawn by clDraw at the 3rd key)', `#clPane [data-ff-price="60x60"]`, 500, `window.__H('clDraw()')`);
  const fzNow = await ev(`(() => { const e = [...document.querySelectorAll('#clPane input[data-ff-fz]')].filter(${vis})[0]; return e ? e.dataset.ffFz : ''; })()`);
  await typeTest('…step 3 drawn by ffRedraw at the 3rd key (the family read / the draft), in a measurement box', `#clPane [data-ff-fz="${fzNow}"]`, 500, `window.__H('ffRedraw()')`);
  // half-typed: "12." → 12 on leaving
  await prep(`#clPane [data-ff-price="60x60"]`);
  for (const ch of '12.') { await key(ch); await sleep(250); }
  const half = await st(`#clPane [data-ff-price="60x60"]`);
  await tab(); await sleep(900);
  const after = await ev(`document.querySelector('#clPane [data-ff-price="60x60"]').value + '|' + window.__H('ffS().price["60x60"]')`);
  ok('"12." allowed while typing (no change, focus kept); left with Tab → 12', half.focus && half.value === '12.' && after === '12|12', [half.value, after]);

  console.log('== step 2: a block\'s price and qty ==');
  await Hm(`CL.step = 2; clDraw();`);
  await sleep(400);
  await clickSel('#clPane [data-bk="mode"][data-bk-v="blocks"]');
  await sleep(400);
  const bkOpen = await ev(`!!document.querySelector('#clPane [data-bk-in="price"]')`);
  if (!bkOpen) { await ev(`(() => { const b = document.querySelector('#clPane [data-bk="open"]'); if (b) b.click(); })()`); await sleep(400); }
  const bid = await ev(`(() => { const e = document.querySelector('#clPane [data-bk-in="price"]'); return e ? e.dataset.bkI : ''; })()`);
  if (bid) {
    await typeTest('a block\'s price', `#clPane [data-bk-in="price"][data-bk-i="${bid}"]`, 700, `window.__H('clDraw()')`);
    await typeTest('a block\'s qty', `#clPane [data-bk-in="qty"][data-bk-i="${bid}"]`, 700);
  } else ok('a block with its price / qty boxes is on the page', false, 'none');

  console.log('\nPAGE ERRORS:', errs.length ? errs.join('\n') : 'none');
  ok('no page error', !errs.length, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  ws.close(); stopAll(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('DRIVE FAILED', e && e.stack || e); stopAll(); process.exit(1); });
