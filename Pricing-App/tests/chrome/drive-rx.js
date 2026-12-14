// node drive-rx.js <Pricing-App dir> <out dir> — Colour + size blocks (one colour per block) + each row's own text, real clicks in headless Chrome.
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
  const prof = path.join(H, 'prof-rx'); fs.rmSync(prof, { recursive: true, force: true });   // its own profile: the driver before it may still be closing its Chrome (EPERM on Windows)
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

  console.log('== A · New listing: Green = 709, Blue = 310, Red = 410 × 6 sizes ==');
  await open(1, 'new');
  await Hm(`Object.assign(cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Green = 709\\nBlue = 310\\nRed = 410', sizes: '60x60\\n60x90\\n60x120\\n60x150\\n70 Round\\n90 Round', price: '39.99', design: 'Marigold' }); cwSync(); CL.step = 2; clDraw();`);
  await sleep(300);
  // the text first, by our rules (a real click), then Use selected (a real click)
  await clickSel('#clPane [data-cn="rules"]');
  await until(`!!document.querySelector('#clPane [data-cn="use"]')`, 15000, 'Prepare from our rules');
  await clickSel('#clPane [data-cn="use"]');
  await sleep(500);
  const T = JSON.parse(await Hm(`JSON.stringify({ t: CL.title, b: CL.bullets, c: CL.colour, z: CL.size })`));
  ok('Prepare from our rules + Use selected (clicked): the text written once, for Green 60x60', T.c === 'Green' && /Green/.test(T.t) && T.b.length >= 5, T);
  await clickSel('#clPane [data-bk="mode"][data-bk-v="blocks"]');
  ok('switch clicked: Block 1 = Green (the 1st colour), open, no size ticked, no rows', /^Block 1/.test(await openBlock()) && (await Hm(`JSON.stringify(ffS().blocks.map(b => b.colours))`)) === '[["green"]]' && (await kids()).length === 0, [await openBlock(), await kids()]);
  ok('…its colour is a label; ALL 6 sizes are chips, none ticked', (await text('#clPane .bk-block.is-open [data-bk-col="green"]')) === 'Green' && (await ev(`document.querySelectorAll('#clPane .bk-block.is-open [data-bk="z"]').length`)) === 6 && (await ev(`document.querySelectorAll('#clPane .bk-block.is-open [data-bk="z"].is-on').length`)) === 0);
  ok('…"+ share these sizes with another colour" link', /\+ share these sizes with another colour/.test(await card()));
  await shot('R1-block1-new', '#clPane [data-bk-card]', { pad: 8 });
  for (const z of ['60x60', '60x90', '60x120']) await clickSel(`#clPane .bk-block.is-open [data-bk="z"][data-bk-k="${z}"]`);
  ok('3 chips clicked → 3 Green rows', JSON.stringify((await kids()).map(k => k.split('|').slice(0, 2).join('|'))) === JSON.stringify(['Green|60x60', 'Green|60x90', 'Green|60x120']), await kids());
  await clickSel('#clPane [data-bk="add"]');
  ok('+ Add block → Block 2 = Blue (the next colour), open, no size ticked', /^Block 2/.test(await openBlock()) && (await text('#clPane .bk-block.is-open [data-bk-col="blue"]')) === 'Blue' && (await ev(`document.querySelectorAll('#clPane .bk-block.is-open [data-bk="z"].is-on').length`)) === 0);
  await clickSel('#clPane .bk-block.is-open [data-bk="z"][data-bk-k="60x90"]');
  await clickSel('#clPane .bk-block.is-open [data-bk="z"][data-bk-k="70r"]');
  ok('a size click in block 2 never changes block 1 (still 60x60, 60x90, 60x120)', (await Hm(`JSON.stringify(ffS().blocks.map(b => b.sizes))`)) === '[["60x60","60x90","60x120"],["60x90","70r"]]', await Hm(`JSON.stringify(ffS().blocks.map(b => b.sizes))`));
  await clickSel('#clPane [data-bk="add"]');
  await clickSel('#clPane .bk-block.is-open [data-bk="z"][data-bk-k="90r"]');
  ok('+ Add block → Block 3 = Red; 90 Round clicked', /^Block 3/.test(await openBlock()) && (await text('#clPane .bk-block.is-open [data-bk-col="red"]')) === 'Red');
  const pairs = (await kids()).map(k => k.split('|').slice(0, 2).join('|'));
  ok('3 colours × 6 sizes, 3 / 2 / 1 picked = 6 rows in block order', JSON.stringify(pairs) === JSON.stringify(['Green|60x60', 'Green|60x90', 'Green|60x120', 'Blue|60x90', 'Blue|70 Round', 'Red|90 Round']), pairs);
  ok('every colour has a block: "+ Add block" greyed, "Every colour has a block"', (await ev(`document.querySelector('#clPane [data-bk="add"]').disabled`)) === true && /Every colour has a block/.test(await card()));
  await ev(`document.querySelector('#clPane [data-bk="add"]').click()`); await sleep(150);
  ok('…clicking it changes nothing', (await Hm(`ffS().blocks.length`)) === 3);
  await shot('R2-three-blocks', '#clPane [data-bk-card]', { pad: 8 });
  // the colours box at the top, typed in (real input events)
  const box = '#clPane [data-cw-in="colours"]';
  await typeIn(box, 'Green = 709\nBlue = 310\nRed = 410\nNavy = 201');
  ok('a colour typed at the top later → its own new block (Block 4 = Navy)', (await Hm(`JSON.stringify(ffS().blocks.map(b => b.colours))`)) === '[["green"],["blue"],["red"],["navy"]]', await Hm(`JSON.stringify(ffS().blocks.map(b => b.colours))`));
  await typeIn(box, 'Green = 709\nBlue = 310\nRed = 410');
  ok('…taken out at the top → its block goes, with "Navy was taken out at the top — its block was removed"', (await Hm(`ffS().blocks.length`)) === 3 && /Navy was taken out at the top — its block was removed/.test(await card()), await card());
  await shot('R3-colour-removed-note', '#clPane [data-bk-card]', { pad: 8, maxH: 260 });
  // share: Navy again at the top, its own block removed (✕), then shared into Block 1
  await typeIn(box, 'Green = 709\nBlue = 310\nRed = 410\nNavy = 201');
  await clickSel('#clPane .bk-block.is-open [data-bk="del"]');
  if (!/^Block 1/.test(await openBlock() || '')) await clickSel('#clPane [data-bk-block] [data-bk="open"]');
  await clickSel('#clPane .bk-block.is-open [data-bk="share"]');
  const shareChips = await ev(`[...document.querySelectorAll('#clPane .bk-block.is-open [data-bk-sharelist] [data-bk="c"]')].map(b => b.dataset.bkK)`);
  ok('"+ share these sizes with another colour" (clicked): only Navy is offered (Blue / Red have their own block)', JSON.stringify(shareChips) === '["navy"]', shareChips);
  await clickSel('#clPane .bk-block.is-open [data-bk-sharelist] [data-bk="c"][data-bk-k="navy"]');
  ok('…Navy clicked: Navy × Green\'s 3 sizes → 9 rows', (await kids()).length === 9 && (await kids()).filter(k => /^Navy/.test(k)).length === 3, await kids());
  await shot('R4-shared', '#clPane .bk-block.is-open', { pad: 6 });
  await clickSel('#clPane .bk-block.is-open .bk-colx[data-bk-k="navy"]');
  await typeIn(box, 'Green = 709\nBlue = 310\nRed = 410');
  ok('…Navy ✕ and out at the top: the 6 rows again', (await kids()).length === 6, await kids());
  ok('step 2 says the rows cost no AI', /each of the 6 rows gets its own colour and size from it by our rules — no extra AI cost per row/.test(await ev(`document.getElementById('clPane').textContent.replace(/\\s+/g, ' ')`)));

  console.log('== step 3: each row\'s own text, checked ==');
  await Hm(`CL.step = 3; Object.assign(ffS(), { exempt: true, fulfil: 'FBA', parentSku: 'RTC-RX-P' }); clDraw();`);
  await sleep(500);
  const rows = JSON.parse(await Hm(`JSON.stringify(ffRows().map(r => { const c = ffContent(r); return { p: !!r.parent, k: r.colour + ' ' + r.size, t: c.title, b: c.bullets, d: c.desc, hl: c.hl }; }))`));
  rows.filter(r => !r.p).forEach(r => console.log('   ', r.k.padEnd(16), '|', r.t));
  const COL = ['Green', 'Blue', 'Red'];
  ok('each row\'s title has ITS colour (2nd) and ITS size (at the end), no other colour', rows.filter(r => !r.p).every(r => { const [c, ...z] = r.k.split(' '); const zt = /Round/.test(r.k) ? parseInt(z[0], 10) + ' Inch' : z[0] + ' Inch'; return r.t.startsWith('Ridhi ' + c + ' ') && r.t.endsWith(zt) && COL.filter(x => x !== c).every(x => !new RegExp('\\b' + x + '\\b').test(r.t)); }), rows.map(r => r.t));
  ok('no row names another colour or 60x150 (sold in no colour) anywhere in its text', rows.filter(r => !r.p).every(r => { const c = r.k.split(' ')[0], all = [r.t, ...r.b, r.d, r.hl].join(' '); return COL.filter(x => x !== c).every(x => !new RegExp('\\b' + x + '\\b').test(all)) && !/60x150/.test(all); }));
  const par = rows.find(r => r.p);
  ok('the parent: no single colour; its description lists sizes per colour', !COL.some(x => new RegExp('\\b' + x + '\\b').test(par.t)) && (/Available in Green: 60x60, 60x90 and 60x120 Inch; Blue: 60x90 Inch and 70 Inch Round; Red: 90 Inch Round\./.test(par.d + par.b.join(' '))), [par.t, par.b[0], par.d.slice(0, 300)]);
  await clickSel('#clPane [data-ff="check"]');
  await sleep(600);
  // (13 Dec 2026) a length that falls short is never padded by itself: its button in Check rows, clicked (every row)
  const fitW = await Hm(`JSON.stringify(FF.checked.warns.filter(w => w.col === 'Text').map(w => w.msg))`);
  ok('Check rows: a bullet one character short (299) is not padded by itself — "Lengths: bullet 2 (299) …" with [Add true sentences]', /Lengths: bullet \d \(\d+\) not 300–450 characters/.test(fitW) && await ev(`!!document.querySelector('#clPane [data-ff="fit"][data-ff-v="bullets"]')`), fitW);
  if (await ev(`!!document.querySelector('#clPane [data-ff="fit"][data-ff-v="bullets"]')`)) { await clickSel('#clPane [data-ff="fit"][data-ff-v="bullets"]'); await sleep(600); }
  const tags = await ev(`[...document.querySelectorAll('#clPane [data-rx-tag]')].map(x => x.textContent)`);
  ok('Check rows (clicked): every row "Text ✓"', tags.length === 6 && tags.every(x => x === 'Text ✓'), [tags, await Hm(`JSON.stringify(FF.checked.warns.filter(w => w.col === 'Text').map(w => w.sku + ': ' + w.msg + ' ' + JSON.stringify(w.act || null)))`), await Hm(`JSON.stringify(ffRows().filter(r => !r.parent).map(r => ffContent(r).bullets.slice(-1)[0].slice(-120)))`)]);
  ok('…no ✨ rewrite button (nothing fails)', !(await ev(`!!document.querySelector('#clPane [data-rx-fix]')`)));
  await ev(`document.getElementById('ffFillAll') && (document.getElementById('ffFillAll').style.position = 'static')`);
  await shot('R5-rows-text-ok', '#clPane .ff-vt', { pad: 6, maxH: 900 });
  // a row's text edited by hand to name another colour
  await Hm(`(() => { const r = ffRows().find(x => x.colour === 'Blue' && /70/.test(x.size)), c = ffContent(r); ffS().over[r.key] = Object.assign({}, ffS().over[r.key], { bullets: c.bullets.slice(0, -1).concat([c.bullets[c.bullets.length - 1].replace('Beautiful and useful, long after the celebration is over.', 'It looks lovely with our Green napkins on the table, too.')]) }); FF.memo.k = ''; clDraw(); })()`);
  await sleep(300);
  await clickSel('#clPane [data-ff="check"]');
  await sleep(600);
  const tags2 = await ev(`[...document.querySelectorAll('#clPane [data-rx-tag]')].map(x => x.textContent)`);
  ok('a row naming another colour: "Text ⚠ 1" on it, "Text ✓" on the 5 others', tags2.filter(x => x === 'Text ⚠ 1').length === 1 && tags2.filter(x => x === 'Text ✓').length === 5, tags2);
  const warnLine = await ev(`[...document.querySelectorAll('#clPane .ff-list li')].map(l => l.textContent.replace(/\\s+/g, ' ').trim()).find(l => /names Green [(]not this/.test(l)) || ''`);
  ok('…the Check rows list: "Bullet 5: names Green (not this row\'s colour)" — said once (not again as the family check\'s line)', /Bullet \d+: names Green \(not this row's colour\)/.test(warnLine) && !(await ev("[...document.querySelectorAll('#clPane .ff-list li')].some(l => /Another child.s fact/.test(l.textContent))")), warnLine);
  const fixTxt = await text('#clPane [data-rx-fix]');
  const fixOn = await ev(`!document.querySelector('#clPane [data-rx="fix"]').disabled`);
  ok('…"✨ Rewrite the failing sentences", its cost shown first, enabled', fixOn && /1 sentence in 1 row — (about \$[0-9.]+|under \$0\.01), one small question per row; only when you click/.test(fixTxt || ''), fixTxt);
  const asked0 = JSON.parse(await get('http://127.0.0.1:3123/__asked')).filter(q => q.task === 'mix_rewrite').length;
  ok('…never automatic: no mix_rewrite asked before the click', asked0 === 0, asked0);
  await ev(`document.getElementById('ffFillAll') && (document.getElementById('ffFillAll').style.position = 'static')`);
  await shot('R6-rewrite-button', '#clPane [data-rx-fix]', { pad: 70, extraH: 40 });
  await shot('R6b-row-mark', '#clPane .ff-vt', { pad: 6, maxH: 900 });
  await clickSel('#clPane [data-rx="fix"]');
  await until(`!document.querySelector('#clPane [data-rx="fix"]') || !/Rewriting/.test(document.querySelector('#clPane [data-rx="fix"]').textContent)`, 15000, 'the rewrite');
  await sleep(600);
  const asked1 = JSON.parse(await get('http://127.0.0.1:3123/__asked')).filter(q => q.task === 'mix_rewrite');
  const d1 = asked1.length ? JSON.parse(asked1[0].d) : {};
  ok('✨ clicked: ONE question for that row (its colour Blue, its size, "Green" to leave out)', asked1.length === 1 && d1.ours && d1.ours.colour === 'Blue' && /70/.test(d1.ours.size) && d1.items[0].drop.includes('Green'), d1);
  const after = await Hm(`(() => { const r = ffRows().find(x => x.colour === 'Blue' && /70/.test(x.size)); return ffContent(r).bullets.slice(-1)[0]; })()`);
  const tags3 = await ev(`[...document.querySelectorAll('#clPane [data-rx-tag]')].map(x => x.textContent)`);
  ok('…the sentence rewritten, checked again: every row "Text ✓"', !/Green/.test(after) && tags3.length === 6 && tags3.every(x => x === 'Text ✓'), [after, tags3, await Hm('FF.msg')]);
  console.log('  message:', await Hm('FF.msg'));

  console.log('== B · Existing listing (family RTC-BLK-P: Black 60x60, Black 60x90) ==');
  await open(2, 'clone');
  await Hm(`CL.src = 'RTC-101-6060'; CL.step = 2; clClone('RTC-101-6060')`);
  await sleep(500);
  await Hm(`Object.assign(cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Black = 101\\nWhite = 102', sizes: '60x60\\n60x90\\n60x120', price: '39.99' }); cwSync(); CL.step = 2; clDraw();`);
  await sleep(300);
  await clickSel('#clPane [data-bk="mode"][data-bk-v="blocks"]');
  ok('blocks on: Block 1 = Black, no size ticked', (await Hm(`JSON.stringify(ffS().blocks.map(b => [b.colours, b.sizes]))`)) === '[[["black"],[]]]');
  await clickSel('#clPane .bk-block.is-open [data-bk="z"][data-bk-k="60x120"]');
  await clickSel('#clPane [data-bk="add"]');
  await clickSel('#clPane .bk-block.is-open [data-bk="z"][data-bk-k="60x60"]');
  ok('Black 60x120 + White 60x60 → 2 new rows', JSON.stringify((await kids()).map(k => k.split('|').slice(0, 2).join('|'))) === '["Black|60x120","White|60x60"]', await kids());
  const av = await Hm('rxAvailLine()');
  ok('sold = the rows + the family: "Available in Black: 60x60, 60x90 and 60x120 Inch; White: 60x60 Inch."', av === 'Available in Black: 60x60, 60x90 and 60x120 Inch; White: 60x60 Inch.', av);
  const eRows = JSON.parse(await Hm(`JSON.stringify(ffRows().filter(r => !r.parent).map(r => { const c = ffContent(r); return { k: r.colour, all: [c.title, ...c.bullets, c.desc, c.hl].join(' ') }; }))`));
  ok('…no row names the other colour', eRows.every(r => !new RegExp('\\b' + (r.k === 'Black' ? 'White' : 'Black') + '\\b').test(r.all)), eRows);
  const sends = JSON.parse(await get('http://127.0.0.1:3123/__asked')).filter(q => q.lcreate || q.lfeed || q.lfix === 'patch' || q.lfix === 'put');
  ok('nothing sent to Amazon (no create / patch / feed call)', sends.length === 0, sends);
  ok('no page errors', !errs.length, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  console.log('PAGE ERRORS:', errs.length ? '\n' + errs.join('\n') : 'none');
  ws.close();
  stopAll();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('DRIVE FAILED', e && e.stack || e); stopAll(); process.exit(1); });
