// node drive-hand.js <Pricing-App dir> <out dir> — THE DOWNLOAD IS NEVER BLOCKED + MY HAND EDITS ALWAYS WIN (14 Dec 2026): real clicks,
// real typing and real keys in headless Chrome. Copy from RTC-148-6090 (Ridhi); Material typed over the copied "Cotton" (step 2); Special
// Features 1 "Hand Block Print" and 2 "Hand Block" typed + Enter (not in Amazon's list: kept, an orange note, Enter never picks a match);
// Country of Origin India → Nepal; a row's own title; Check rows with errors → "Download anyway — N errors" → the .xlsm and the .txt
// saved, the typed values in them exactly as typed; Prepare + Use all, then a reload of the page ("Continue it"): every hand edit kept;
// "Undo my edit" (Fill for all rows, the row's title, step 2) puts the automatic value back. Nothing sent. Server: serve-sz.js.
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
setTimeout(() => { console.log('WATCHDOG: stuck at ' + (global.__step || '?')); process.exit(2); }, +(process.env.WD || 300000)).unref();
const MK = '[marketplace_id=ATVPDKIKX0DER]', LT = '[language_tag=en_US]';
const SF1 = `special_feature${MK}${LT}#1.value`, SF2 = `special_feature${MK}${LT}#2.value`, COO = `country_of_origin${MK}#1.value`;
const MY_TITLE = 'My own title for the Ivory 60x90 tablecloth';
(async () => {
  const srv = spawn(process.execPath, [path.join(H, 'serve-sz.js'), path.join(APP, 'public')], { stdio: 'ignore' }); procs.push(srv);
  const prof = path.join(H, 'prof-hand'); fs.rmSync(prof, { recursive: true, force: true });
  const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--remote-debugging-port=9338', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1366,900', 'about:blank'], { stdio: 'ignore' }); procs.push(chrome);
  let target;
  for (let i = 0; i < 80 && !target; i++) { await sleep(150); try { target = JSON.parse(await get('http://127.0.0.1:9338/json/list')).find(t => t.type === 'page'); } catch (e) { /* not up yet */ } }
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
    if (o.view) { // what the screen shows now (no scrolling, no style change): the element where it stands, the clip in page places
      const v = await ev(`(() => { const p = ${o.pad || 0}, b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: Math.max(0, b.left - p), y: Math.max(0, b.top - p) + scrollY, w: b.width + p * 2, h: Math.min(innerHeight, b.height + p * 2 + ${o.extraH || 0}) }; })()`);
      const p = await send('Page.captureScreenshot', { format: 'png', clip: { x: v.x, y: v.y, width: v.w, height: v.h, scale: 1 } });
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(p.result.data, 'base64'));
      console.log('  shot', name, Math.round(v.w) + '×' + Math.round(v.h), '(screen)');
      return;
    }
    await ev("(() => { if (!document.getElementById('shotcss')) { const s = document.createElement('style'); s.id = 'shotcss'; s.textContent = '.ff-fillall{position:static!important}'; document.head.appendChild(s); } })()");
    const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b0 = e.getBoundingClientRect(); window.scrollTo(0, Math.max(0, b0.top + scrollY - 130)); const b = e.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }; })()`);
    if (!r) { console.log('  (no ' + sel + ' for ' + name + ')'); await ev("(() => { const s = document.getElementById('shotcss'); if (s) s.remove(); })()"); return; }
    await sleep(200);
    const pad = o.pad || 0, h = Math.min(o.maxH || 3800, r.h + pad * 2 + (o.extraH || 0));
    const p = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: h, scale: 1 } });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(p.result.data, 'base64'));
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    await ev("(() => { const s = document.getElementById('shotcss'); if (s) s.remove(); })()"); await sleep(250);
    console.log('  shot', name, Math.round(r.w) + '×' + Math.round(h));
  };
  // a REAL click: the mouse pressed and released at a point the page itself says is on the element; a covered element is a failure
  const missed = [];
  const realClick = async (sel, o) => {
    const at = () => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
    if (!(await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.scrollIntoView({ block: ${JSON.stringify((o && o.block) || 'center')}, behavior: 'instant' }); return true; })()`))) throw new Error('no element ' + sel);
    let r = await at();
    for (let i = 0; i < 20; i++) { await sleep(60); const r2 = await at(); if (r2 && r && Math.abs(r2.x - r.x) < 0.5 && Math.abs(r2.y - r.y) < 0.5) break; r = r2; }
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y });
    await sleep(200);
    const pt = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); for (const fy of [0.6, 0.5, 0.7, 0.4, 0.8]) for (const fx of [0.5, 0.35, 0.65]) { const x = b.left + b.width * fx, y = b.top + b.height * fy, h = document.elementFromPoint(x, y); if (h && (h === e || e.contains(h))) return { x, y }; } return { x: b.left + b.width / 2, y: b.top + b.height / 2, miss: true }; })()`);
    if (pt) { r.x = pt.x; r.y = pt.y; if (pt.miss) { missed.push(sel); console.log('  (no clear point on ' + sel + ')'); } await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y }); await sleep(120); }
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 });
    await sleep(350);
  };
  const typeKeys = async text => { for (const ch of text) { await send('Input.insertText', { text: ch }); await sleep(15); } await sleep(300); };
  const key = async (k, code, vk) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    await sleep(300);
  };
  // a box clicked, its text selected (as a double-click / Ctrl+A would), then typed key by key
  const typeInto = async (sel, text) => { await realClick(sel); await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (e && e.select) e.select(); })()`); await typeKeys(text); };
  // the panel's "Filled automatically" fold: opened by a real click when closed
  const openAuto = async () => { if (!(await ev(`!!document.querySelector('#ffFillAll details[data-ff-open="auto"][open]')`))) await realClick('#ffFillAll details[data-ff-open="auto"] > summary'); await sleep(300); };
  // orange (our warning ink), never the red of an error: red well over blue, green between
  const orange = c => { const m = String(c).match(/\d+/g) || [], [r, g, bl] = m.map(Number); return r > bl + 60 && g >= 60 && g < r; };
  const fa = name => `#ffFillAll [data-ff-fa="${name}"]`;
  const combo = name => `#ffFillAll [data-ff-combo="${name}"]`;
  const settle = () => sleep(900);
  const { tablecloth2 } = require(path.join(APP, 'tests/tablecloth2-fixture.js'));
  fs.writeFileSync(path.join(H, 'tpl-hand.xlsm'), Buffer.from(tablecloth2({ brands: ['Ridhi', 'CPC'] })));
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT }).catch(() => send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT }));
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  const openApp = async r => {
    await send('Page.navigate', { url: `http://127.0.0.1:3126/?r=${r}#create` });
    await until(`typeof window.__H === 'function' && !!document.getElementById('appView') && !document.getElementById('appView').classList.contains('hide')`, 20000, 'the app signed in');
    await ev(`document.getElementById('tabCreate').click()`);
    await until(`!document.getElementById('paneCreate').classList.contains('hide') && !!document.querySelector('#clPane [data-cw="tab"][data-cw-v="clone"]')`, 15000, 'Create Listing open');
  };
  const goStep = async n => {
    if (await ev(`!!document.querySelector('#clPane .cw-step[data-cw-n="${n}"][disabled]')`)) console.log('  (step ' + n + ' button disabled: ' + (await ev(`(document.querySelector('#clPane [data-cw-need]') || {}).textContent || ''`)) + ')');
    await realClick(`#clPane .cw-step[data-cw-n="${n}"]`);
    await until(`window.__H("CL.step === ${n}")`, 8000, 'step ' + n);
    await sleep(500);
  };
  // what the person typed, read back from the page
  const state = async () => JSON.parse(await Hm(`(() => { FF.memo.k = ''; FF.cmemo.clear(); const t = FF.tpl[ffPt()], rows = ffRows(), kids = rows.filter(r => !r.parent), ps = rows[0] && rows[0].parent ? rows[0].sku : '';
    const at = n => t.cols.findIndex(c => c.name === n), cells = r => ffCells(r, t, ffAttrPlain(), ps), k0 = kids.find(r => /Ivory/.test(r.colour) && /60x90/.test(r.size)) || kids[0];
    return JSON.stringify({ n: kids.length, sf1: kids.map(r => cells(r)[at(${JSON.stringify(SF1)})]), sf2: kids.map(r => cells(r)[at(${JSON.stringify(SF2)})]), coo: kids.map(r => cells(r)[at(${JSON.stringify(COO)})]),
      title: ffContent(k0).title, key: k0.key, material: cwWb().material, step: CL.step }); })()`));
  const files = () => fs.readdirSync(OUT).filter(n => !/\.(png|crdownload|tmp)$/.test(n));
  const downloaded = async re => { const t0 = Date.now(); while (Date.now() - t0 < 10000) { const f = files().find(n => re.test(n)); if (f) { await sleep(300); return f; } await sleep(150); } return null; };

  console.log('== 1 · Copy from RTC-148-6090; Material typed over the copied "Cotton" (step 2) ==');
  await openApp(1);
  await realClick('#clPane [data-cw="tab"][data-cw-v="clone"]');
  await Hm(`fetch('/tpl-hand.xlsm').then(r => r.arrayBuffer()).then(b => ffTemplateUpload(new File([b], 'TABLECLOTH.xlsm')))`);
  await sleep(500);
  await Hm(`CL.step = 2; clDraw()`); await sleep(300);
  await realClick('#clPane [data-cl-in="src"]');
  await typeKeys('RTC-148-6090');
  await realClick('#clPane [data-cl="clone"]');
  await until(`window.__H("CL.cloned === 'RTC-148-6090' && !CL.busy")`, 15000, 'the copy');
  await sleep(300);
  ok('copied: Material "Cotton" (the copied SKU\'s)', (await Hm(`cwWb().material`)) === 'Cotton', await Hm(`cwWb().material`));
  // colours, sizes and price as the other drivers set them; no UPC and not GTIN-exempt: an error on every child
  await Hm(`Object.assign(cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', price: '39.99', method: 'block', print: 'Hand Block Print', colours: 'Ivory = 401\\nTeal = 402', sizes: '60x90\\n60x120' }); cwSync(); Object.assign(ffS(), { exempt: false, fulfil: 'FBA' }); clDraw()`);
  await sleep(400);
  await typeInto('#clPane [data-cw-in="material"]', 'Linen Blend');
  await settle();
  ok('typed (real keys): Material "Linen Blend" — "Undo my edit" under it', (await Hm(`cwWb().material`)) === 'Linen Blend' && (await ev(`!!document.querySelector('#clPane [data-cw="undohand"][data-cw-k="material"]')`)), await Hm(`JSON.stringify([cwWb().material, cwWb().hand, cwWb().handWas])`));
  await shot('hand-1-step2-material', '#clPane [data-cw-in="material"]', { pad: 40, extraH: 30 });
  // ✨ Prepare the text, then Use all (real clicks) — step 3 opens once the text is chosen
  const prepare = async () => {
    await until(`!!document.querySelector('#clPane [data-cl="prep"]:not([disabled])')`, 8000, 'Prepare');
    await Hm(`CL.prepared = 0`);
    await realClick('#clPane [data-cl="prep"]');
    await until(`window.__H("!CL.busy && !!CL.prepared")`, 20000, 'Prepare done');
    await sleep(400);
    if (await ev(`!!document.querySelector('#clPane [data-cl="aiuseall"]')`)) { await realClick('#clPane [data-cl="aiuseall"]'); await sleep(500); return true; }
    return false;
  };
  console.log('  Prepare + Use all (real clicks):', await prepare());

  console.log('== 2 · step 3: Special Features typed + Enter, Country of Origin, a row\'s own title ==');
  await goStep(3);
  await until(`!!document.querySelector('#ffFillAll')`, 10000, 'Fill for all rows');
  await openAuto();
  ok('Special Features 1 and Country of Origin are in "Fill for all rows" (filled automatically)', await ev(`!!document.querySelector(${JSON.stringify(combo(SF1))}) && !!document.querySelector(${JSON.stringify(combo(COO))})`));
  const auto0 = await state();
  console.log('  automatic:', JSON.stringify({ sf1: auto0.sf1[0], sf2: auto0.sf2[0], coo: auto0.coo[0], title: auto0.title }));
  // Special Features 2: "Ab" typed shows its matches, none picked; then "Hand Block" + Enter → as typed
  await typeInto(combo(SF2), 'Ab');
  const pop = await ev(`(() => { const p = document.getElementById('ffComboPop'); return p && p.style.display !== 'none' ? { n: p.querySelectorAll('[data-ff-co]').length, hi: p.querySelectorAll('.is-hi').length, first: (p.querySelector('[data-ff-co]') || {}).textContent } : null; })()`);
  ok('typed "Ab": the list shows its matches (Abrasion Resistant …) — none picked (Enter would keep what is typed)', !!pop && pop.n >= 2 && pop.hi === 0, pop);
  await ev(`(() => { const e = document.querySelector(${JSON.stringify(combo(SF2))}); if (e && e.select) e.select(); })()`);
  await typeKeys('Hand Block');
  await key('Enter', 'Enter', 13);
  await settle();
  ok('Special Features 2: "Hand Block" + Enter (real key) → kept exactly as typed on every child', (await state()).sf2.every(v => v === 'Hand Block'), (await state()).sf2);
  await openAuto();
  await typeInto(combo(SF1), 'Hand Block Print');
  await key('Enter', 'Enter', 13);
  await settle();
  let st = await state();
  ok('Special Features 1: "Hand Block Print" + Enter → kept exactly as typed on every child (never left out, never the closest allowed)', st.n === 4 && st.sf1.every(v => v === 'Hand Block Print'), st.sf1);
  // the box keeps the focus after the redraw and its list opens again: nothing marked in it, so Enter again changes nothing
  const pop2 = await ev(`(() => { const p = document.getElementById('ffComboPop'), a = document.activeElement; return { box: !!(a && a.dataset && a.dataset.ffCombo === ${JSON.stringify(SF1)}), open: !!p && p.style.display !== 'none', hi: p ? p.querySelectorAll('.is-hi').length : 0 }; })()`);
  await key('Enter', 'Enter', 13);
  await settle();
  ok('…the box still has the focus, its list open with nothing marked: Enter again keeps "Hand Block Print" (never the first of the list)', pop2.box && pop2.hi === 0 && (await state()).sf1.every(v => v === 'Hand Block Print'), [pop2, (await state()).sf1]);
  await realClick('#clPane [data-ff-you]');                // a click outside the box (the line on top): the list closes
  await openAuto();
  const note = await ev(`(() => { const e = document.querySelector(${JSON.stringify(fa(SF1) + ' [data-ff-kept]')}); return e ? { t: e.textContent, c: getComputedStyle(e).color, red: e.closest('.is-red') ? 1 : 0, choose: /choose one/.test(e.closest('[data-ff-fa]').textContent) } : null; })()`);
  ok('…only an orange note under the box: "“Hand Block Print” is not in Amazon\'s list — kept as you typed" — never red, never "choose one"', !!note && note.t === '“Hand Block Print” is not in Amazon\'s list — kept as you typed' && !note.red && !note.choose && orange(note.c), note);
  ok('…and "Undo my edit" beside it', await ev(`!!document.querySelector(${JSON.stringify(fa(SF1) + ' [data-ff="undofill"]')})`));
  // the picture: the page at its top (the panel in its place, not stuck), the panel's own content scrolled to the entry
  await ev(`window.scrollTo(0, 0)`); await sleep(400);
  await ev(`(() => { const b = document.getElementById('ffFillAll'), e = document.querySelector(${JSON.stringify(fa(SF1))}); b.scrollTop += e.getBoundingClientRect().top - b.getBoundingClientRect().top - 40; })()`); await sleep(400);
  await shot('hand-2-kept-note', fa(SF1), { pad: 20, extraH: 10, view: true });
  await typeInto(combo(COO), 'Nepal');
  await key('Enter', 'Enter', 13);
  await settle();
  ok('Country of Origin: India (automatic) → Nepal typed, on every child', auto0.coo.every(v => v === 'India') && (await state()).coo.every(v => v === 'Nepal'), [auto0.coo, (await state()).coo]);
  // a row's own title: the row opened by a real click, its title typed
  // the keyboard is still in "Fill for all rows" (it stays open over the top of the rows, by design): the row clicked where it shows, below it
  await realClick(`#clPane [data-ff-row="${auto0.key}"] > span:nth-child(2)`, { block: 'end' });   // its colour name
  try { await until(`!!document.querySelector('#ffEd textarea[data-ff-over="title"]')`, 8000, 'the row editor'); }
  catch (e) { console.log('  STATE', await Hm(`JSON.stringify({ sel: FF.sel, ed: !!document.getElementById('ffEd'), act: document.activeElement && (document.activeElement.outerHTML || '').slice(0, 120), row: !!document.querySelector('[data-ff-row="${auto0.key}"]'), fa: (document.getElementById('ffFillAll') || {}).className })`)); throw e; }
  await typeInto('#ffEd textarea[data-ff-over="title"]', MY_TITLE);
  await settle();
  ok('the Ivory 60x90 row\'s own title typed', (await state()).title === MY_TITLE, (await state()).title);

  console.log('== 3 · Check rows with errors → "Download anyway — N errors": the .xlsm and the .txt ==');
  await realClick('#clPane [data-ff="check"]');
  await sleep(800);
  const chk = JSON.parse(await Hm(`JSON.stringify({ e: FF.checked.errs.length, sf: FF.checked.errs.filter(e => /special_feature|country_of_origin/.test(e.col)).length, w: FF.checked.warns.filter(w => /kept as you typed/.test(w.msg)).map(w => w.msg) })`));
  ok('Check rows: errors (no UPC); the typed Special Features are warnings "kept as you typed", never errors', chk.e > 0 && chk.sf === 0 && chk.w.some(m => /^"Hand Block Print" is not in Amazon's list for .+ — kept as you typed$/.test(m)), chk);
  const btn = await ev(`(() => { const b = document.querySelector('#clPane [data-ff="dl"]'), t = document.querySelector('#clPane [data-ff="dltxt"]'); return { b: b && b.textContent, bd: !!(b && b.disabled), td: !!(t && t.disabled) }; })()`);
  ok(`the button: "Download anyway — ${chk.e} errors", not disabled; ".txt" not disabled`, btn.b === `Download anyway — ${chk.e} errors` && !btn.bd && !btn.td, btn);
  await shot('hand-3-download-anyway', '#clPane [data-ff="dl"]', { pad: 60, extraH: 40 });
  await realClick('#clPane [data-ff="dl"]');
  const xf = await downloaded(/\.xlsm$/);
  ok('a real click on "Download anyway" → the .xlsm saved (no popup)', !!xf && fs.statSync(path.join(OUT, xf)).size > 1000, files());
  const msg = await Hm(`FF.msg`);
  ok('…said: "N errors still in it (downloaded anyway)"', new RegExp(`${chk.e} errors still in it \\(downloaded anyway\\)`).test(msg || ''), msg);
  await realClick('#clPane [data-ff="dltxt"]');
  const tf = await downloaded(/\.txt$/);
  ok('a real click on ".txt" → the .txt saved', !!tf, files());
  if (tf) {
    const lines = fs.readFileSync(path.join(OUT, tf), 'utf8').split(/\r?\n/).map(l => l.split('\t'));
    const kidL = lines.filter(c => c.includes('Hand Block Print'));
    ok('the .txt: every child line has "Hand Block Print", "Hand Block" and "Nepal" exactly as typed', kidL.length === 4 && kidL.every(c => c.includes('Hand Block') && c.includes('Nepal')), kidL.length);
    ok('…and the Ivory 60x90 row has its own title', lines.some(c => c.includes(MY_TITLE)));
  }
  if (xf) {
    const b64 = fs.readFileSync(path.join(OUT, xf)).toString('base64');
    const inX = JSON.parse(await Hm(`(async () => { const b = Uint8Array.from(atob(${JSON.stringify(b64)}), c => c.charCodeAt(0)); const f = await lcUnzip(b, () => true); const t = Object.entries(f).filter(([n]) => /xl.(worksheets|sharedStrings)/.test(n)).map(([n, x]) => new TextDecoder().decode(x)).join(' ');
      return JSON.stringify({ hbp: (t.match(/>Hand Block Print</g) || []).length, hb: (t.match(/>Hand Block</g) || []).length, nepal: (t.match(/>Nepal</g) || []).length, title: t.includes(${JSON.stringify(MY_TITLE)}) }); })()`));
    ok('the .xlsm saved: "Hand Block Print", "Hand Block", "Nepal" on the 4 children, the row\'s own title', inX.hbp === 4 && inX.hb === 4 && inX.nepal >= 4 && inX.title, inX);
  }

  console.log('== 4 · Prepare + Use all, Check rows, a reload: every hand edit kept ==');
  const want = { n: 4, sf1: Array(4).fill('Hand Block Print'), sf2: Array(4).fill('Hand Block'), coo: Array(4).fill('Nepal'), title: MY_TITLE, material: 'Linen Blend' };
  const same = s => JSON.stringify(Object.fromEntries(Object.keys(want).map(k => [k, s[k]]))) === JSON.stringify(want);
  await goStep(2);
  console.log('  Prepare + Use all again (real clicks):', await prepare());
  st = await state();
  ok('after Prepare (+ Use all), real clicks: every hand edit kept (Special Features, Country of Origin, the row\'s title, Material)', same(st), st);
  await goStep(3);
  await realClick('#clPane [data-ff="check"]');
  await sleep(800);
  st = await state();
  ok('after Check rows: every hand edit kept', same(st), st);
  await sleep(1500);                                     // the draft saved (600 ms after the last change)
  await openApp(2);
  await until(`!!document.querySelector('#clPane [data-cw="continue"]')`, 10000, '"You have a draft"');
  await realClick('#clPane [data-cw="continue"]');
  await until(`window.__H("CL.msg === 'Draft continued.'")`, 8000, 'the draft continued');
  // the test page's Firestore lives in memory (fb.js): the template is uploaded again after a reload (the real one keeps it for the team)
  if (!(await Hm(`!!FF.tpl[ffPt()]`))) { await Hm(`fetch('/tpl-hand.xlsm').then(r => r.arrayBuffer()).then(b => ffTemplateUpload(new File([b], 'TABLECLOTH.xlsm')))`); await sleep(500); }
  if ((await Hm(`CL.step`)) !== 3) await goStep(3);
  try { await until(`window.__H("!!FF.tpl[ffPt()] && CL.step === 3 && !!document.querySelector('#ffFillAll')")`, 15000, 'the draft continued, step 3'); }
  catch (e) { console.log('  STATE', await Hm(`JSON.stringify({ step: CL.step, pt: CL.pt, tpl: Object.keys(FF.tpl), loading: FF.loading, fa: !!document.querySelector('#ffFillAll'), msg: CL.msg, ffmsg: FF.msg, need: (document.querySelector('#clPane [data-cw-need]') || {}).textContent })`)); throw e; }
  await sleep(600);
  st = await state();
  ok('after a reload of the page and "Continue it": every hand edit kept', same(st), st);
  await openAuto();
  const note2 = await ev(`!!document.querySelector(${JSON.stringify(fa(SF1) + ' [data-ff-kept]')})`);
  ok('…the orange note again', note2);

  console.log('== 5 · "Undo my edit" puts the automatic value back ==');
  await realClick(fa(SF1) + ' [data-ff="undofill"]');
  await settle();
  st = await state();
  ok(`Special Features 1: Undo (real click) → "${auto0.sf1[0]}" again (automatic); Special Features 2 still "Hand Block"`, st.sf1.every(v => v === auto0.sf1[0]) && st.sf2.every(v => v === 'Hand Block'), [st.sf1, st.sf2]);
  await openAuto();
  await realClick(fa(COO) + ' [data-ff="undofill"]');
  await settle();
  ok('Country of Origin: Undo → India again', (await state()).coo.every(v => v === 'India'), (await state()).coo);
  await realClick(`#clPane [data-ff-row="${auto0.key}"] > span:nth-child(2)`, { block: 'end' });   // its colour name
  await until(`!!document.querySelector('#ffEd [data-ff="undoover"][data-ff-f="title"]')`, 8000, 'the title\'s Undo');
  await realClick('#ffEd [data-ff="undoover"][data-ff-f="title"]');
  await settle();
  st = await state();
  ok('the row\'s title: Undo → the chosen title again (not the typed one)', st.title !== MY_TITLE && !!st.title && !(await ev(`!!document.querySelector('#ffEd [data-ff="undoover"][data-ff-f="title"]')`)), st.title);
  await goStep(2);
  await realClick('#clPane [data-cw="undohand"][data-cw-k="material"]');
  await settle();
  ok('step 2 Material: Undo → "Cotton" (the copied value) again; the button gone', (await Hm(`cwWb().material`)) === 'Cotton' && !(await ev(`!!document.querySelector('#clPane [data-cw="undohand"][data-cw-k="material"]')`)), await Hm(`cwWb().material`));

  const all = JSON.parse(await get('http://127.0.0.1:3126/__asked'));
  const sends = all.filter(x => x.method !== 'GET' || !(x.cache || x.lfix === 'get' || x.lfix === 'schema' || x.task === 'status' || x.daily));
  ok('nothing sent to Amazon: every call a GET read (cache, schema, ?lfix=get, AI status)', sends.length === 0, sends.slice(0, 5));
  ok('every real click landed on its own element — nothing covered it', !missed.length, missed);
  ok('no page errors', !errs.length, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  console.log('PAGE ERRORS:', errs.length ? '\n' + errs.join('\n') : 'none');
  ws.close();
  stopAll();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('DRIVE FAILED', e && e.stack || e); stopAll(); process.exit(1); });
