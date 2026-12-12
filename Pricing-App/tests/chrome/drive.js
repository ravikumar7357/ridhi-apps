// node drive.js <Pricing-App dir> <out dir> — the real page (built index.html) in headless Chrome over the DevTools protocol:
// Create Listing → New listing → fetch competitors → step 2 (votes, comparison, Mix + cost) → ✨ Mix → step 3 (Fill for all rows dropdown,
// Starting SKU) → a backend before the paste ("AI mix needs the backend update", Prepare from our rules). Starts its own server and
// Chrome and stops both at the end. Prints every page error.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), http = require('http');
const APP = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]), H = __dirname;
fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';   // CHROME=<path> to use another
const sleep = ms => new Promise(r => setTimeout(r, ms));
const get = u => new Promise((res, rej) => http.get(u, r => { let b = ''; r.on('data', d => (b += d)); r.on('end', () => res(b)); }).on('error', rej));
const procs = [];
const stopAll = () => procs.forEach(p => { try { p.kill(); } catch (e) { /* gone */ } });
process.on('exit', stopAll);
(async () => {
  const srv = spawn(process.execPath, [path.join(H, 'serve.js'), path.join(APP, 'public')], { stdio: 'ignore' }); procs.push(srv);
  const prof = path.join(H, 'prof'); fs.rmSync(prof, { recursive: true, force: true });
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9333', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1366,900', 'about:blank'], { stdio: 'ignore' }); procs.push(chrome);
  let target;
  for (let i = 0; i < 80 && !target; i++) { await sleep(150); try { target = JSON.parse(await get('http://127.0.0.1:9333/json/list')).find(t => t.type === 'page'); } catch (e) { /* not up yet */ } }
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
  const view = async name => { const p = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(p.result.data, 'base64')); console.log('  shot', name, '(viewport)'); };
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });

  const open = async r => {
    await send('Page.navigate', { url: `http://127.0.0.1:3123/?r=${r}#create` });
    await until(`typeof window.__H === 'function' && !!document.getElementById('appView') && !document.getElementById('appView').classList.contains('hide')`, 20000, 'the app signed in');
    await ev(`document.getElementById('tabCreate').click()`);
    try { await until(`!document.getElementById('paneCreate').classList.contains('hide') && !!document.querySelector('#clPane [data-cw="tab"][data-cw-v="new"]')`, 15000, 'Create Listing open'); }
    catch (e) { console.log('  pane hidden:', await ev(`document.getElementById('paneCreate').className`), '| hash', await ev('location.hash'), '| clPane:', (await ev(`document.getElementById('clPane').innerHTML`) || '').replace(/\s+/g, ' ').slice(0, 1500)); console.log('  errors so far:', errs.slice(0, 8)); throw e; }
    await ev(`document.querySelector('#clPane [data-cw="tab"][data-cw-v="new"]').click()`);
    await until(`!!document.querySelector('#clPane [data-cn-in="input"]')`, 8000, 'the competitor box');
    await Hm(`aiStatusCheck ? aiStatusCheck() : null`);
  };
  const fetchComps = async list => {
    await ev(`(() => { const t = document.querySelector('#clPane [data-cn-in="input"]'); t.value = ${JSON.stringify(list)}; t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(700);                                    // the box is read on the redraw 450 ms after typing (Fetch N then enabled)
    await ev(`document.querySelector('#clPane [data-cn="fetch"]').click()`);
    try { await until(`window.__H('!cnS().busy && cnS().fetchedAt > 0')`, 20000, 'the fetch'); }
    catch (e) { console.log('  fetch debug:', await Hm('JSON.stringify({ msg: CL.msg, busy: CL.busy, s: { input: cnS().input, asins: cnS().asins, busy: cnS().busy, st: cnS().st, fetchedAt: cnS().fetchedAt } })'), '| button:', await ev("(() => { const b = document.querySelector('#clPane [data-cn=fetch]'); return b ? b.outerHTML.slice(0, 300) : 'none'; })()"), '| errs', errs.slice(0, 5), '| asked', await get('http://127.0.0.1:3123/__asked')); throw e; }
    await sleep(300);
  };
  console.log('== 1 · the page with the new backend ==');
  await open(1);
  await fetchComps('B0MIXAAAA1 B0MIXBBBB2 B0MIXCCCC3 B0MIXDDDD4 B0NOTHERE9');
  console.log('  read:', await Hm(`cnS().comps.length + ' read; ' + JSON.stringify(cnS().st) + ' | ' + CL.msg`));
  await shot('1-step1-competitors', '#clPane [data-cw-comp]', { pad: 8 });
  await shot('1-step1-page', '#clPane', { maxH: 2400 });
  await Hm(`fetch('/tpl.xlsm').then(r => r.arrayBuffer()).then(b => ffTemplateUpload(new File([b], 'TABLECLOTH_2.xlsm')))`);
  await sleep(700); await Hm('clDraw()');
  console.log('  template:', await Hm(`JSON.stringify({ pt: ffPt(), clPt: CL.pt, tpl: Object.keys(FF.tpl || {}), msg: FF.msg, s1: cwStepState().s1 })`));
  await shot('1-step1-after-template', '#clPane', { maxH: 2400 });
  await Hm(`Object.assign(cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Indigo Garden = 401', sizes: '90x60\\n120x60', price: '39.99', design: 'Indigo Garden' }); cwSync(); clDraw();`);
  await ev(`document.querySelector('#clPane [data-cw="next"]').click()`);
  await sleep(500);
  console.log('  step', await Hm('CL.step'), '| msg:', await Hm('CL.msg'));
  await ev(`document.querySelectorAll('#clPane [data-cn-votes], #clPane [data-cn-side]').forEach(d => { d.open = true; d.dispatchEvent(new Event('toggle')); })`);
  await sleep(300);
  await shot('2-step2-votes', '#clPane [data-cn-votes]', { pad: 6 });
  await shot('2-step2-side', '#clPane [data-cn-side]', { pad: 6 });
  const costLine = await ev(`(document.querySelector('#clPane [data-cn-cost]') || {}).textContent || ''`);
  console.log('  Mix button cost line:', JSON.stringify(costLine));
  await shot('2-step2-mixbutton', '#clPane .cn-mixb', { pad: 30 });
  await shot('2-step2-page', '#clPane', { maxH: 3800 });
  const genBtn = await ev(`(() => { const b = [...document.querySelectorAll('#clPane [data-cn="gen"]')].find(x => !x.disabled); if (b) b.click(); return !!b; })()`);
  console.log('  ✨ Mix clicked:', genBtn);
  await until(`window.__H('!!cnS().gen && !cnS().busy')`, 30000, 'the mix');
  await sleep(400);
  console.log('  after Mix:', await Hm(`CL.msg`));
  console.log('  marks:', await Hm(`JSON.stringify([].concat(...(cnS().gen.bullets || []).map(b => b.fixed || [])).slice(0, 8))`));
  await shot('3-mix-result', '#clPane', { maxH: 3800 });
  await ev(`(() => { const b = document.querySelector('#clPane [data-cn="use"]'); if (b) b.click(); })()`);
  await sleep(400);
  await ev(`(() => { const b = document.querySelector('#clPane [data-cw="next"]'); if (b) b.click(); })()`);
  await sleep(500);
  console.log('  step', await Hm('CL.step'), '| msg:', await Hm('CL.msg'));
  await Hm(`Object.assign(ffS(), { exempt: true, fulfil: 'FBA', parentSku: 'RTC-IG-P' }); FF.open = Object.assign(FF.open || {}, { adv: true }); ffChanged(true);`);
  await sleep(600);
  console.log('  step 3 rows:', await Hm(`ffRows().length + ' rows; red ' + (ffFillCols(FF.tpl[ffPt()], ffRows()).red)`));
  await shot('4-step3-fillall', '#clPane #ffFillAll', { pad: 6 });
  await ev(`(() => { const t = document.querySelector('#clPane [data-ff-in="startSku"]'); t.value = 'RTC-IG-003'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(900);
  await Hm(`clDraw()`);
  await sleep(200);
  await ev(`document.getElementById('ffFillAll').style.position = 'static'`);   // the panel is sticky (by design): out of the way for this picture
  await shot('4-step3-skus', '#clPane [data-ff-skgrid]', { pad: 40, extraH: 520 });
  await Hm(`FF.open = Object.assign(FF.open || {}, { auto: true }); clDraw();`); await sleep(300);
  await ev(`(() => { const t = document.querySelector('#clPane [data-ff-combo^="country_of_origin"]'); t.scrollIntoView({ block: 'center' }); t.focus(); t.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); t.value = 'ind'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(300);
  console.log('  dropdown:', await ev(`(() => { const p = document.getElementById('ffComboPop'); return p ? p.style.display + ' · ' + p.querySelectorAll('[role=option]').length + ' options: ' + [...p.querySelectorAll('[role=option]')].slice(0, 5).map(o => o.textContent).join(', ') : 'none'; })()`));
  await view('4-step3-dropdown');
  await ev(`document.activeElement && document.activeElement.blur()`);

  console.log('== 2 · a backend before the paste ==');
  await get('http://127.0.0.1:3123/__mode?old=1');
  await ev('sessionStorage.clear()');                    // a person who never had the new backend: no status kept from the first run
  await open(2);
  await fetchComps('B0MIXAAAA1 B0MIXBBBB2 B0MIXCCCC3');
  await Hm(`fetch('/tpl.xlsm').then(r => r.arrayBuffer()).then(b => ffTemplateUpload(new File([b], 'TABLECLOTH_2.xlsm')))`); await sleep(700);
  console.log('  read:', await Hm(`cnS().comps.length + ' read via ' + cnS().via + ' | ' + CL.msg`));
  await Hm(`Object.assign(cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Indigo Garden = 401', sizes: '90x60', price: '39.99', design: 'Indigo Garden' }); cwSync(); clDraw();`);
  await ev(`document.querySelector('#clPane [data-cw="next"]').click()`);
  await sleep(500);
  console.log('  Mix button:', JSON.stringify(await ev(`[...document.querySelectorAll('#clPane .cn-mixb button')].map(b => (b.disabled ? '[off] ' : '') + b.textContent.replace(/\\s+/g, ' ').trim()).join(' | ')`)));
  await shot('5-oldbackend-mixbutton', '#clPane .cn-mixb', { pad: 30 });
  await ev(`document.querySelector('#clPane [data-cn="rules"]').click()`);
  await until(`window.__H('!!cnS().gen && !cnS().busy')`, 20000, 'rules');
  console.log('  Prepare from our rules →', await Hm(`cnS().gen.by + ' | ' + CL.msg`));
  const asked = JSON.parse(await get('http://127.0.0.1:3123/__asked'));
  console.log('  backend calls:', [...new Set(asked.map(q => q.lfix ? 'lfix=' + q.lfix : q.task ? 'ai ' + q.task : Object.keys(q).filter(k => k !== 'key').slice(0, 2).join('&')))].join(', '));
  console.log('  sends:', asked.filter(q => q.lcreate || q.lfix === 'patch' || q.lfix === 'put').length, '| Firestore writes:', JSON.stringify(await ev(`window.__FB.writes.filter(p => !/^history\\/(lsync|tasknames|fixwatch|fixstatus)/.test(p))`)));
  console.log('\nPAGE ERRORS:', errs.length ? '\n' + errs.join('\n') : 'none');
  ws.close();
  stopAll();
  process.exit(0);
})().catch(e => { console.log('DRIVE FAILED', e && e.stack || e); stopAll(); process.exit(1); });
