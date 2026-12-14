/* THE PAGE KIT (core/page-kit.js, 3 Dec 2026): what every Advertising and Reimbursement page shows the same way, over the real
 * files in one sandbox (the kit, Listing Content's zip helpers, and stand-ins for Search Term Analysis's Apply path).
 *   node tests/page-kit-test.js
 * Covers: the formats ("—" for no data, never 0; money without decimals from $1,000; dates and ranges); the colours; the
 * "coming" state (greyed, soon, says what it waits for, swallows the click); empty / loading / error; pkProduct (ASIN linked to
 * amazon.com/dp in a new tab, copy buttons, SKU, "—" when missing); the drawer (sections in their order, Esc, Tab kept inside,
 * focus back, Close with no tooltip over it); Where it runs (states from the caches, the window and the 7 days, "—" and why);
 * the right action for every state combination; the action bar (what it will do, locked → the steps shown, never hidden; demo
 * refuses; bulk notes); the confirm (dry run first, every change listed, answers on their own change); the shared Apply
 * (expect + undo, dry run, locked → nothing sent); the Excel download (Summary, typed cells, frozen heading, filter, DEMO,
 * the file name, a well-formed workbook); and the wiring (ORDER, the markup, the styles). */
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'src', 'app');
const SRC = ['core/page-kit.js', 'listing/listing-content.js'].map(f => `/* ${f} */\n` + fs.readFileSync(path.join(APP, f), 'utf8')).join('\n;\n');

function makeEl(id) {
  const cls = new Set(/^pk(Drawer|Conf|Toast)$/.test(id) ? ['hide'] : []);
  const el = { id, value: '', checked: false, innerHTML: '', textContent: '', dataset: {}, style: {}, disabled: false, title: '', focused: 0,
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; if (v) cls.add(c); else cls.delete(c); return v; } },
    addEventListener() {}, setAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], focus() { el.focused++; G.active = el; }, closest: () => null, contains: () => true };
  return el;
}
const G = { active: null };
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : stub()), apply: () => stub() });
function app(o) {
  o = o || {};
  let STUBS = [];
  for (let tries = 0; tries < 300; tries++) {
    const els = {}, posts = [], saved = [], moves = [], files = [];
    const $ = id => els[id] || (els[id] = makeEl(id));
    const listeners = {};
    const base = {
      $, els, posts, saved, moves, files, console, Intl, Math, JSON, Promise, Set, Map, Number, String, Object, Array, isFinite, isNaN, Symbol, Proxy, Error, RegExp, Date,
      TextEncoder, TextDecoder, Uint8Array, encodeURIComponent,
      Blob: function (parts) { this.parts = parts; }, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
      setTimeout: (f, ms) => { if (!(ms > 1000)) Promise.resolve().then(f); return 0; }, clearTimeout() {},
      document: { addEventListener: (k, f) => { (listeners[k] = listeners[k] || []).push(f); }, querySelector: () => null, querySelectorAll: () => [],
        createElement: () => ({ click() { files.push(this.download); }, set href(v) {}, get href() { return 'blob:x'; } }), get activeElement() { return G.active; } },
      navigator: { clipboard: { writeText: v => { base.copied = v; } } }, listeners,
      ME: { email: 'asha.verma@example.com', admin: true },
      sdToday: () => '2026-12-03',
      // Search Term Analysis's Apply path, as stand-ins with the same contract
      ADS_CFG: { on: !!o.on, dryRun: !!o.cfgDry, editor: !!o.on, route: !!o.on },
      staApplySteps: () => [{ ok: !!o.on, s: 'the Apply switch', t: 'Apply switched on', who: 'Ravi' }, { ok: !!o.on, s: 'your Apply right', t: 'Your Apply right', who: 'an admin' }],
      staApplyCfg: async () => ({}), staApplyOn: () => !!o.on, staApplyWhy: () => 'Waiting for: the Apply switch',
      staApiCall: x => (x.noIds ? null : { method: 'PUT', path: '/sp/productAds', body: { x: x.id }, expect: { was: 'ENABLED' }, undo: { method: 'PUT', path: '/sp/productAds' } }),
      staApiPlcFold: () => [], ppchEvent: act => ({ t: 1, act }), staWho: e => e, staBrandName: b => ({ SP: 'Ridhi', CPC: 'CPC' }[b] || b),
      staRlSave: async it => { saved.push(JSON.parse(JSON.stringify(it))); }, staRlMove: async (it, from, set) => { moves.push(set.status); Object.assign(it, set); },
      adsPost: async body => { posts.push(JSON.parse(JSON.stringify(body))); return { ok: true, results: body.calls.map(c => ({ ids: c.ids, ok: true, would: 'ok' })) }; },
      staBulkRow: x => (x.noBulk ? { skip: 'no Ad ID' } : { row: { Entity: 'Campaign', 'Campaign ID': x.cid } }), staBulkFiles: async (pairs, tag) => { files.push(tag + ':' + pairs.length); },
      ST: o.ST || { ag: {}, ent: null, rec: null },
    };
    STUBS.forEach(n => { if (!(n in base)) base[n] = stub(); });
    const ctx = vm.createContext(base);
    try {
      vm.runInContext(SRC, ctx, { filename: 'page-kit.js' });
      ctx.run = code => vm.runInContext(code, ctx);
      return ctx;
    } catch (e) {
      const m = /^(\w+) is not defined/.exec(e.message);
      if (!m || STUBS.includes(m[1])) throw e;
      STUBS.push(m[1]);
    }
  }
  throw new Error('too many stubs');
}
// The files of a stored zip (lcZip writes them uncompressed): { name: text }.
function unzip(bytes) {
  const out = {}, dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 0;
  while (p + 30 <= bytes.length && dv.getUint32(p, true) === 0x04034b50) {
    const size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
    const name = new TextDecoder().decode(bytes.slice(p + 30, p + 30 + nl));
    out[name] = new TextDecoder().decode(bytes.slice(p + 30 + nl + xl, p + 30 + nl + xl + size));
    p += 30 + nl + xl + size;
  }
  return out;
}
// Well-formed XML: every tag closed in order, one root, no stray "&".
function wellFormed(xml) {
  const body = xml.replace(/^<\?xml[^>]*\?>/, '');
  if (/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;)/.test(body)) return 'a bare &';
  const stack = [];
  for (const m of body.matchAll(/<(\/?)([A-Za-z_:][\w:.-]*)([^>]*?)(\/?)>/g)) {
    if (m[4]) continue;
    if (m[1]) { if (stack.pop() !== m[2]) return 'closes ' + m[2] + ' out of order'; } else stack.push(m[2]);
  }
  return stack.length ? 'left open: ' + stack.join(',') : '';
}

(async () => {
  const C = app();
  console.log('== formats: "—" for no data, never 0 ==');
  ok('money: two decimals under $1,000, none from $1,000, a real minus', C.run(`[pkMoney(12.5), pkMoney(999.99), pkMoney(1000), pkMoney(2414.6), pkMoney(-35)].join('|')`) === '$12.50|$999.99|$1,000|$2,415|−$35.00');
  ok('no data is "—" in every format — null, undefined, \'\', NaN — and 0 stays 0', C.run(`[pkMoney(null), pkPct(undefined), pkInt(''), pkDays(NaN), pkDay(''), pkMoney(0), pkInt(0)].join('|')`) === '—|—|—|—|—|$0.00|0');
  ok('percent in points, one decimal; Infinity (spend, no sales) says so', C.run(`[pkPct(23.456), pkPct(0), pkPct(Infinity)].join('|')`) === '23.5%|0.0%|no sales');
  ok('units and days: "1 unit", "3 days", "4.5 days", "no sales" for an infinite cover', C.run(`[pkUnits(1), pkUnits(1234), pkDays(1), pkDays(3), pkDays(4.5), pkDays(Infinity)].join('|')`) === '1 unit|1,234 units|1 day|3 days|4.5 days|no sales');
  ok('dates: "5 Dec" this year, with the year otherwise; ranges "25 Oct–23 Nov", across years both years', C.run(`[pkDay('2026-12-05'), pkDay('2025-12-05'), pkRange('2026-10-25','2026-11-23'), pkRange('2025-12-25','2026-01-03')].join('|')`) === '5 Dec|5 Dec 2025|25 Oct–23 Nov|25 Dec 2025–3 Jan 2026', C.run(`pkRange('2025-12-25','2026-01-03')`));
  ok('a missing figure in a cell is the grey hatched "—" with why, never 0', /class="pk-t pk-na" title="Not read">—</.test(C.run(`pkCell('money', null, 'Not read')`)) && C.run(`pkCell('int', 0)`) === '0');

  console.log('== colours, coming, states ==');
  ok('one class per meaning: loss · watch · good · info · no data', ['loss', 'watch', 'good', 'info', 'na'].every(t => C.run(`pkTone('${t}', 'x')`).includes(`pk-${t}`)) && C.run(`pkTone('nope', 'x')`).includes('pk-na'));
  const coming = C.run(`pkComing('14 days', 'the backend\\'s 14-day report')`);
  ok('"coming": greyed, a "soon" tag, the tooltip names what it waits for, aria-disabled (never hidden)', /class="pk-coming"/.test(coming) && /aria-disabled="true"/.test(coming) && />soon</.test(coming) && /title="Coming: waits for the backend&#39;s 14-day report"/.test(coming) && !/hide/.test(coming));
  let stopped = 0;
  C.run('pkComingGuard')({ target: { closest: s => (s === '[data-pkcoming]' ? {} : null) }, preventDefault() { stopped++; }, stopPropagation() { stopped++; } });
  ok('…and its click goes nowhere (caught before any page sees it)', stopped === 2 && C.listeners.click.length === 2);
  ok('empty, loading and error say so in words (role status / alert), the error with Try again', /role="status"/.test(C.run(`pkEmpty('No rows', '<b>fix</b>')`)) && /aria-busy="true"/.test(C.run(`pkLoading()`))
    && /role="alert"[^]*Try again/.test(C.run(`pkError('timeout', 'data-x="1"')`)));

  console.log('== the product ==');
  const pr = C.run(`pkProduct('b0abc12345', ['SKU-1', 'SKU-2'], 'Linen <tablecloth>', '', { parent: 'B0PARENT01' })`);
  ok('picture (a lettered tile without one), title, then ASIN · SKU', /class="pk-pic pk-nopic"/.test(pr) && strip(pr).startsWith('L Linen <tablecloth> ASIN B0ABC12345'), strip(pr));
  ok('the ASIN links to amazon.com/dp/<ASIN> in a new tab (rel noopener)', /href="https:\/\/www\.amazon\.com\/dp\/B0ABC12345" target="_blank" rel="noopener"/.test(pr));
  ok('copy buttons for the ASIN and the SKU', /data-pkcopy="B0ABC12345"/.test(pr) && /data-pkcopy="SKU-1"/.test(pr) && /aria-label="Copy SKU SKU-1"/.test(pr));
  ok('more SKUs: "+1", the list in its tooltip; the parent named; text escaped', /\+1<\/small>/.test(pr) && /title="SKU-1, SKU-2"/.test(pr) && /parent B0PARENT01/.test(pr) && /Linen &lt;tablecloth&gt;/.test(pr));
  const pr2 = C.run(`pkProduct('', '', '', 'https://m.media-amazon.com/images/I/x.jpg')`);
  ok('no ASIN or SKU → "—" (never left out); a picture URL is shown', /ASIN —/.test(strip(pr2)) && /SKU —/.test(strip(pr2)) && /<img src="https:\/\/m\.media-amazon\.com\/images\/I\/x\.jpg"/.test(pr2));
  C.run(`pkClick({ target: { closest: s => (s === '[data-pkcopy]' ? { dataset: { pkcopy: 'B0ABC12345' }, classList: { add() {}, remove() {} } } : null) }, preventDefault() {} })`);
  ok('a copy click puts the text on the clipboard', C.copied === 'B0ABC12345');

  console.log('== the details drawer ==');
  C.run(`pkDrawerOpen({ key: 'k1', title: 'Linen tablecloth', sub: 'Ridhi', history: '<p>h</p>', why: '<p>w</p>', product: '<p>p</p>', act: '<p>a</p>', numbers: '<p>n</p>', where: '<p>wr</p>' })`);
  const body = C.els.pkDrBody.innerHTML, order = [...body.matchAll(/data-pksec="(\w+)"/g)].map(m => m[1]);
  ok('sections in this order: why → Act → Where it runs → Numbers → Product → History', order.join() === 'why,act,where,numbers,product,history', order);
  ok('…with their headings', ['What Sellora recommends and why', 'Act', 'Where it runs', 'Numbers', 'Product', 'History'].every(h => body.includes(`<h4>${h}</h4>`)));
  ok('open: shown, titled, focus on Close', !C.els.pkDrawer.classList.contains('hide') && C.els.pkDrTitle.textContent === 'Linen tablecloth' && (await new Promise(r => setTimeout(r, 0)), C.els.pkDrClose.focused === 1));
  C.run(`pkDrawerOpen({ key: 'k2', title: 'B', why: '<p>w</p>', history: '<p>h</p>' })`);
  ok('a section that does not apply is left out, the order kept', [...C.els.pkDrBody.innerHTML.matchAll(/data-pksec="(\w+)"/g)].map(m => m[1]).join() === 'why,history');
  let prevented = 0;
  C.run('pkKeys')({ key: 'Escape', preventDefault() { prevented++; } });
  ok('Esc closes it', C.els.pkDrawer.classList.contains('hide') && prevented === 1 && C.run('PK.dr') === null);
  // Tab kept inside: three focusable things, focus on the last → Tab goes to the first; on the first → Shift+Tab to the last.
  C.run(`pkDrawerOpen({ title: 'T', why: 'x' })`);
  const f = [makeEl('f1'), makeEl('f2'), makeEl('f3')];
  C.els.pkDrawer.querySelectorAll = () => f;
  f[2].focus();
  C.run('pkKeys')({ key: 'Tab', shiftKey: false, preventDefault() {} });
  const t1 = G.active === f[0];
  C.run('pkKeys')({ key: 'Tab', shiftKey: true, preventDefault() {} });
  ok('Tab and Shift+Tab stay inside the drawer', t1 && G.active === f[2]);
  const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
  const dr = html.slice(html.indexOf('<aside id="pkDrawer"'), html.indexOf('</aside>', html.indexOf('<aside id="pkDrawer"')));
  ok('the drawer is a dialog on the right (aria-modal, labelled), its Close a button with a label and NO tooltip over it', /role="dialog" aria-modal="true" aria-labelledby="pkDrTitle"/.test(dr)
    && /<button type="button" id="pkDrClose" class="pk-dr-x" aria-label="Close details">/.test(dr) && !/id="pkDrClose"[^>]*title=/.test(dr) && /<kbd class="pk-dr-esc"/.test(dr));
  C.run(`pkDrawerClose()`);

  console.log('== the right action from the state ==');
  const ra = x => C.run(`pkRightAction(${JSON.stringify(x)})`);
  ok('campaign enabled + product ad paused → Enable product ad', ra({ cp: 'enabled', ag: 'enabled', ad: 'paused' }).act === 'enable-ad');
  ok('campaign paused + product ad enabled → Enable campaign', ra({ cp: 'paused', ag: 'enabled', ad: 'enabled' }).act === 'enable-cp');
  ok('…or Pause product ad when stock says pause', ra({ cp: 'paused', ag: 'enabled', ad: 'enabled', stock: 'out' }).act === 'pause-ad');
  const arch = ra({ cp: 'archived', ag: 'enabled', ad: 'enabled' });
  ok('campaign archived → no enable (Amazon can\'t): Create campaign, review first', arch.act === 'create' && arch.review && !arch.opts.includes('enable-cp') && /cannot enable/.test(arch.note));
  const none = ra({ inCampaign: false });
  ok('in no campaign → Create auto campaign (review first)', none.act === 'create' && none.review && none.now === 'In no campaign');
  ok('out of stock + enabled → Pause product ad', ra({ cp: 'enabled', ag: 'enabled', ad: 'enabled', stock: 'out' }).act === 'pause-ad');
  const back = ra({ cp: 'enabled', ag: 'enabled', ad: 'paused', stock: 'back', byStock: true });
  ok('back in stock + paused by Sellora → Enable product ad (said why)', back.act === 'enable-ad' && /Sellora paused it for stock/.test(back.note));
  ok('out of stock + already paused → no change (nothing enabled into a stock-out)', ra({ cp: 'enabled', ag: 'enabled', ad: 'paused', stock: 'out' }).act === 'none');
  const unk = ra({ cp: 'paused', ag: '', ad: '' });
  ok('campaign paused, the ad\'s own state not read → Enable campaign, and it says the ad state is not read', unk.act === 'enable-cp' && /not read/.test(unk.note));
  ok('running → no change; every choice written "state now → after"', ra({ cp: 'enabled', ag: 'enabled', ad: 'enabled' }).act === 'none' && ['now', 'after'].every(k => typeof back[k] === 'string' && back[k]));
  ok('the choices never pause what is paused nor enable what is archived', !ra({ cp: 'enabled', ag: 'enabled', ad: 'paused' }).opts.includes('pause-ad') && !arch.opts.some(k => /^enable/.test(k)));

  console.log('== where it runs: from the caches, never guessed ==');
  const ST = { ag: { SP: { rows: [
    { ag: 'AG1', cid: 'CP1', a: 'B0A1', sku: 'S1', i: 1000, c: 20, sp: 40, o: 4, s: 120, st: 'E' },
    { ag: 'AG2', cid: 'CP2', a: 'B0A1', sku: 'S1', i: 500, c: 10, sp: 15, o: 0, s: 0, st: 'a' },
    { ag: 'AG2', cid: 'CP2', a: 'B0A2', sku: 'S2', i: 0, c: 0, sp: 0, o: 0, s: 0, st: 'a' },
    { ag: 'AG3', cid: 'CP3', a: 'B0A1', sku: 'S1', i: 9, c: 1, sp: 1, o: 0, s: 0, st: 'c' }] } },
  ent: { d: { SP: { cp: { CP1: ['Ridhi · exact', 'ENABLED', 25], CP2: ['Ridhi · auto', 'ENABLED', 10], CP3: ['Ridhi · old', 'PAUSED', 5] },
    ag: { AG1: ['CP1', 'Group 1', 0.75, 'ENABLED'], AG2: ['CP2', 'Group 2', 0.5, 'ENABLED'], AG3: ['CP3', 'Group 3', 0.6, 'ENABLED'] } } } },
  rec: { from: '2026-11-26', to: '2026-12-02', d: { SP: { rows: [{ ag: 'AG1', t: 'linen', c: 5, sp: 9, o: 1, s: 30 }, { ag: 'AG1', t: 'cloth', c: 3, sp: 3, o: 0, s: 0 }, { ag: 'AG2', t: 'x', c: 2, sp: 2, o: 0, s: 0 }] } } } };
  const W = app({ ST });
  const wr = W.run(`pkWhereRows({ brand: 'SP', asins: ['B0A1'] })`);
  ok('one row per campaign × ad group the product is in (3), with names from the entities record', wr.length === 3 && wr.map(r => r.cn).join('|') === 'Ridhi · exact|Ridhi · auto|Ridhi · old');
  ok('states: campaign, ad group and the product ad\'s own (paused under a paused campaign: not read, not guessed)', wr[0].cpSt === 'enabled' && wr[0].own.st === 'enabled' && wr[1].own.st === 'paused' && wr[2].cpSt === 'paused' && wr[2].own.st === '');
  ok('budget and the ad group\'s default bid from the record', wr[0].budget === 25 && wr[0].bid.v === 0.75);
  ok('the window\'s figures with CTR, ACoS, CPC, CVR worked from them; units "—" (not in the report)', wr[0].w.i === 1000 && wr[0].w.ctr === 2 && Math.abs(wr[0].w.acos - 33.333) < 0.01 && wr[0].w.cpc === 2 && wr[0].w.cvr === 20 && wr[0].w.u === null);
  ok('spend with no sales: ACoS is "no sales", not 0 and not "—"', wr[1].w.acos === Infinity);
  ok('last 7 days where the ad group advertises only this product (AG1: the search terms summed)', wr[0].d7 && wr[0].d7.c === 8 && wr[0].d7.sp === 12 && wr[0].d7.s === 30);
  ok('…"—" and why where it advertises more (AG2: 2 products)', wr[1].d7 === null && /advertises 2 products/.test(wr[1].d7Why));
  ok('each row with its right action: enabled → none, ad paused → Enable product ad, campaign paused → Enable campaign', wr.map(r => r.act.act).join() === 'none,enable-ad,enable-cp');
  const out = W.run(`pkWhereRows({ brand: 'SP', asins: ['B0A1'], stock: 'out' })`);
  ok('out of stock: the running ad → Pause product ad', out[0].act.act === 'pause-ad');
  const wh = W.run(`pkWhereHtml(pkWhereRows({ brand: 'SP', asins: ['B0A1'] }), { id: 'w1', win: '30 d · 3 Nov–2 Dec', d7: '7 d · 26 Nov–2 Dec' })`);
  ok('the table: the ten figures, each for the window AND the last 7 days, labelled with their dates', ['Impr.', 'Clicks', 'CTR', 'Spend', 'Ad sales', 'Orders', 'Units', 'ACoS', 'CPC', 'CVR'].every(h => wh.includes(`<th class="num">${h}</th>`))
    && (wh.match(/30 d · 3 Nov–2 Dec/g) || []).length === 3 && (wh.match(/7 d · 26 Nov–2 Dec/g) || []).length === 3);
  ok('the right action pre-filled (a select per row) and written "now → after"', (wh.match(/<select class="pk-wact"/g) || []).length === 3 && /<option value="enable-ad" selected>/.test(wh) && /→ <b>Product ad enabled<\/b>/.test(wh));
  ok('a row with nothing to do is not ticked (its tick off until an action is chosen)', /data-pkwtick="0" data-pkid="w1" disabled/.test(wh) && /data-pkwtick="1" data-pkid="w1" checked/.test(wh));
  W.run(`pkChange({ target: { dataset: { pkid: 'w1', pkwact: '0' }, value: 'pause-ad' } })`);
  const ch = W.run(`pkWhereChanges('w1', 'SP', { reason: 'test' })`);
  ok('choosing another action ticks that row; the changes carry the review item and "now → after"', ch.length === 3 && ch[0].act === 'pause-ad' && ch[0].item.kind === 'stock' && ch[0].item.stock.act === 'pause-ad' && ch[0].where === 'Ridhi · exact · Group 1');
  ok('a product ad cannot go in the bulk file (no Ad ID): said on the change', /Ad ID/.test(ch[0].bulkSkip) && ch.find(c => c.act === 'enable-cp').bulkSkip === '');
  const cw = W.run(`pkWhereRows({ brand: 'SP', cids: ['CP2'] })`);
  ok('campaign rows: its ad groups, the figures summed, the ASINs it advertises', cw.length === 1 && cw[0].agn === 'Group 2' && cw[0].w.sp === 15 && cw[0].asins.join() === 'B0A1,B0A2');

  console.log('== the action bar ==');
  const A = app();
  A.run(`pkActions({ id: 'a1', list: () => [{ act: 'pause-ad' }, { act: 'pause-ad' }, { act: 'enable-cp' }], apply: async () => ({}), review: async l => 'sent ' + l.length, bulk: async l => 'bulk ' + l.length })`);
  const bar = A.run(`pkActionsHtml('a1')`);
  ok('each button says what it will do: "Pause 2 ads, enable 1 campaign"', strip(bar).includes('Pause 2 ads, enable 1 campaign'), strip(bar));
  ok('locked: "🔒 Apply to Amazon" disabled, the missing steps shown on the bar (never hidden)', /data-pkact="apply"[^>]*disabled>🔒 Apply to Amazon/.test(bar) && /Apply is locked — waiting for: the Apply switch \(Ravi\), your Apply right \(an admin\)/.test(bar));
  ok('Send to review and Add to bulk file work while Apply is locked', /data-pkact="review" data-pkid="a1">/.test(bar) && /data-pkact="bulk" data-pkid="a1">/.test(bar));
  const U = app({ on: true });
  U.run(`pkActions({ id: 'u1', list: () => [{ act: 'enable-ad', bulkSkip: 'no Ad ID' }, { act: 'enable-cp' }], apply: async () => ({}), review: async () => '', bulk: async l => 'bulk ' + l.length })`);
  const ubar = U.run(`pkActionsHtml('u1')`);
  ok('unlocked: Apply to Amazon open; a change the bulk file cannot carry is said ("1 not in the bulk file")', /data-pkact="apply" data-pkid="u1">Apply to Amazon/.test(ubar) && /1 not in the bulk file/.test(ubar) && !/locked/.test(ubar));
  ok('the bulk file gets only what it can carry', (await U.run(`pkRun('u1', 'bulk')`)) === 'bulk 1');
  ok('Send to review hands the list over and says what happened', (await A.run(`pkRun('a1', 'review')`)) === 'sent 3' && !A.els.pkToast.classList.contains('hide'));
  A.run(`pkActions({ id: 'd1', list: () => [{ act: 'pause-ad' }], demo: () => true, apply: async () => ({}), review: async () => 'NO', bulk: async () => 'NO' })`);
  const dm = []; for (const w of ['apply', 'review', 'bulk']) dm.push(await A.run(`pkRun('d1', '${w}')`));
  ok('demo data: Apply, review and the file refuse ("off while the demo is on"), nothing handed over', dm.every(m => /off while the demo is on/.test(m)) && !dm.includes('NO'), dm);
  A.run(`pkActions({ id: 'e1', list: () => [], apply: async () => ({}), review: async () => '', bulk: async () => '' })`);
  ok('nothing ticked: the buttons are off and say so', /Nothing ticked/.test(A.run(`pkActionsHtml('e1')`)) && (A.run(`pkActionsHtml('e1')`).match(/disabled/g) || []).length >= 3);

  console.log('== the confirm: a dry run first, every change listed ==');
  const P = app({ on: true });
  P.run(`var ITEMS = [pkStateItem('SP', { cid: 'CP1', ag: 'AG1', cn: 'Ridhi · exact', agn: 'Group 1', sku: 'S1', asin: 'B0A1' }, 'pause-ad', { reason: 'test' }),
    Object.assign(pkStateItem('SP', { cid: 'CP2', ag: 'AG2', cn: 'Ridhi · auto', sku: 'S2' }, 'enable-ad', { reason: 'test' }), { noIds: true })];
    pkActions({ id: 'c1', list: () => ITEMS.map(it => ({ act: it.stock.act, item: it, what: it.what, where: it.cn, now: 'Ad enabled', after: 'Ad paused', noCall: it.noIds ? 'its ids are not on record' : '' })),
      apply: (l, dry) => pkApplyItems(l.map(c => c.item), dry), review: async () => '', bulk: async () => '' })`);
  P.run(`pkRun('c1', 'apply')`);
  const cb = P.els.pkConfBody.innerHTML;
  ok('Apply opens the confirm listing every change: what, where, now → after', !P.els.pkConf.classList.contains('hide') && (cb.match(/<tr>/g) || []).length === 3 && /Pause product ad · S1/.test(cb) && /Ad enabled → <b>Ad paused<\/b>/.test(cb));
  ok('"Apply for real" is off until a dry run answered', P.els.pkConfReal.disabled === true && /Pause 1 ad, enable 1 ad/.test(P.els.pkConfTitle.textContent));
  const dry = await P.run(`pkConfGo(true)`);
  ok('the dry run asks Amazon only (dryRun: true), every call with expect and undo', P.posts.length === 1 && P.posts[0].ads === 'apply' && P.posts[0].dryRun === true && P.posts[0].calls.every(c => c.call.expect && c.call.undo));
  ok('…each answer on its own change; one with no ids says "no call"', /would apply/.test(P.els.pkConfR0.innerHTML) && /no call: its ids are not on record/.test(P.els.pkConfR1.innerHTML) && P.els.pkConfReal.disabled === false && dry.results.length === 1);
  await P.run(`pkConfGo(false)`);
  ok('then for real (dryRun: false): applied, with an undo kept; the confirm closes', P.posts[1].dryRun === false && P.moves.includes('applied') && P.els.pkConf.classList.contains('hide'));
  ok('each item saved approved by this person first (a trail step), as the review list keeps it', P.saved.length >= 1 && P.saved.every(x => x.status === 'approved' && x.approvedBy === 'asha.verma@example.com' && x.trail.some(t => t.act === 'approved')));
  const L = app();
  const lres = await L.run(`pkApplyItems([pkStateItem('SP', { cid: 'C', ag: 'G', sku: 'S' }, 'pause-ad')], true)`);
  ok('locked: nothing is sent, the missing steps said', L.posts.length === 0 && /not switched on yet/.test(lres.msg));

  console.log('== the Excel download ==');
  const X = app();
  const book = X.run(`pkExportBook({ page: 'Inventory Guard', brand: 'Ridhi', from: '2026-11-03', to: '2026-12-02', sources: [['Stock', '2026-12-02 05:00']], filters: [['Cover', 'under 5 days'], ['Search', '']],
    totals: [['Spend at risk', 123.456, 'money']], sheets: [{ name: 'Out of stock: ads running', cols: [{ h: 'ASIN', t: 'text' }, { h: 'Spend 7 d', t: 'money' }, { h: 'ACoS', t: 'pct' }, { h: 'Runs out', t: 'date' }, { h: 'Units', t: 'int' }],
    rows: [['B0A1', 12.5, 33.3, '2026-12-05', 3], ['B0A2', null, Infinity, '', 0]] }] })`);
  ok('file name Sellora_<Page>_<Brand>_<from>_<to>.xlsx', book.name === 'Sellora_InventoryGuard_Ridhi_2026-11-03_2026-12-02.xlsx', book.name);
  const sum = book.sheets[0];
  const sv = k => (sum.rows.find(r => r[0] === k) || [])[1];
  ok('sheet 1 "Summary": page, brand, the window with its dates, data as of per source, filters applied (empty ones left out), rows, totals',
    sum.name === 'Summary' && sv('Page') === 'Inventory Guard' && sv('Brand') === 'Ridhi' && sv('Window') === '3 Nov–2 Dec' && sv('From').t === 'date' && sv('Data as of · Stock') === '2026-12-02 05:00'
    && sv('Filters applied') === 'Cover: under 5 days' && sv('Rows · Out of stock ads running').v === 2 && sv('Spend at risk').t === 'money', sum.rows);
  ok('sheet names Excel accepts (no ":"), unique', book.sheets[1].name === 'Out of stock ads running');
  const demo = X.run(`pkExportBook({ page: 'Dayparting', brand: 'CPC', demo: true, sheets: [] })`);
  ok('demo data: DEMO in the file name and the Summary; a page without a window is dated today', demo.name === 'Sellora_Dayparting_DEMO_CPC_2026-12-03.xlsx' && demo.sheets[0].rows[0][0] === 'DEMO', demo.name);
  const files = unzip(X.run(`pkXlsxBook(${JSON.stringify(book.sheets)})`));
  ok('a workbook: content types, workbook, two sheets, styles', ['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/styles.xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels'].every(n => files[n]), Object.keys(files));
  const bad = Object.entries(files).map(([n, x]) => [n, wellFormed(x)]).filter(([, e]) => e);
  ok('every part well-formed XML', !bad.length, bad);
  const s2 = files['xl/worksheets/sheet2.xml'];
  ok('numbers as numbers: money with 2 decimals (style 2), % as % (0.333, style 3), whole numbers (style 4)', /<c r="B2" s="2"><v>12.5<\/v><\/c>/.test(s2) && /<c r="C2" s="3"><v>0.333<\/v><\/c>/.test(s2) && /<c r="E2" s="4"><v>3<\/v><\/c>/.test(s2));
  ok('dates as dates (an Excel day number, d mmm yyyy)', /<c r="D2" s="6"><v>46361<\/v><\/c>/.test(s2) && /formatCode="d mmm yyyy"/.test(files['xl/styles.xml']) && /formatCode="0.0%"/.test(files['xl/styles.xml']));
  ok('money is stored to the cent, as shown (the Summary\'s 123.456 → 123.46)', /<v>123\.46<\/v>/.test(files['xl/worksheets/sheet1.xml']) && !/123\.456/.test(files['xl/worksheets/sheet1.xml']));
  ok('no data left empty — never 0 (B3 and C3 and D3 have no cell); a real 0 stays 0', !/r="B3"/.test(s2) && !/r="C3"/.test(s2) && !/r="D3"/.test(s2) && /<c r="E3" s="4"><v>0<\/v><\/c>/.test(s2));
  ok('the heading bold and frozen, a filter on it (named for Excel)', /<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"\/>/.test(s2) && /<autoFilter ref="A1:E3"\/>/.test(s2) && /s="1"><is><t xml:space="preserve">ASIN</.test(s2)
    && /_xlnm\._FilterDatabase" localSheetId="1" hidden="1">'Out of stock ads running'!\$A\$1:\$E\$3</.test(files['xl/workbook.xml']));
  ok('the Summary has no filter (a list of label and value)', !/autoFilter/.test(files['xl/worksheets/sheet1.xml']));
  const plain = unzip(X.run(`pkXlsxBook([{ name: 'Sponsored Products Campaigns', rows: [['Entity', 'Bid'], ['Keyword', 0.5]] }])`));
  ok('the bulk file\'s plain sheet is written as before (no formats, no filter, two styles)', /<cellXfs count="2">/.test(plain['xl/styles.xml']) && !/autoFilter|definedName/.test(plain['xl/worksheets/sheet1.xml'] + plain['xl/workbook.xml']));
  X.run(`pkExportReg('Test page', () => ({ page: 'Test page', brand: 'All', sheets: [] }))`);
  const run = X.run(`pkExportRun('Test page')`);
  ok('"Download Excel" downloads the page\'s workbook by its name', X.files.includes('Sellora_Testpage_All_2026-12-03.xlsx') && run.name === 'Sellora_Testpage_All_2026-12-03.xlsx', X.files);

  console.log('== wiring ==');
  const ORD = fs.readFileSync(path.join(APP, 'ORDER'), 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  const at = f => ORD.indexOf(f);
  ok('ORDER: the kit once, after the core and before the Reimbursement and Advertising pages', ORD.filter(f => f === 'core/page-kit.js').length === 1 && at('core/page-kit.js') > at('core/backend.js')
    && at('core/page-kit.js') < at('reimb/reimb-core.js') && at('core/page-kit.js') < at('ads/search-terms.js') && at('core/page-kit.js') < at('ads/inv-guard.js'));
  ok('the markup: one drawer, one confirm, one message line', ['pkDrawer', 'pkDrTitle', 'pkDrSub', 'pkDrBody', 'pkDrClose', 'pkDrMsg', 'pkConf', 'pkConfTitle', 'pkConfBody', 'pkConfNote', 'pkConfDry', 'pkConfReal', 'pkToast'].every(id => (html.match(new RegExp(`id="${id}"`, 'g')) || []).length === 1));
  const css = fs.readFileSync(path.join(ROOT, 'src', 'styles.css'), 'utf8'), kit = css.slice(css.indexOf('THE PAGE KIT'));
  ok('the styles: one commented block, tokens only (light and dark follow), no !important', css.indexOf('THE PAGE KIT') > 0 && !/!important/.test(kit) && /\.pk-na\{[^}]*repeating-linear-gradient/.test(kit) && /\.pk-loss\{background:var\(--bad-bg\)/.test(kit) && !/#[0-9a-f]{6}/i.test(kit.replace(/background:#fff/g, '')));
  ok('the bulk file\'s writer lives in the kit; Search Term Analysis forwards to it (no second copy)', /function staXlsxBook\(sheets\) \{\r?\n  return pkXlsxBook\(sheets\);/.test(fs.readFileSync(path.join(APP, 'ads', 'search-terms.js'), 'utf8'))
    && (fs.readFileSync(path.join(APP, 'ads', 'search-terms.js'), 'utf8').match(/<cellXfs count=/g) || []).length === 0);

  console.log('== Numbers from two stores, never one figure from two windows (3 Dec 2026, fixes from the screens) ==');
  const NR = [{ ag: 'g1', cid: 'c1', a: 'B0N', sku: 'N-1', i: 393, c: 13, sp: 9.5, o: 1, s: 30, st: 'E' }, { ag: 'g2', cid: 'c2', a: 'B0N', sku: 'N-1', i: 607, c: 20, sp: 20.25, o: 2, s: 70, st: 'a' },
    { ag: 'g3', cid: 'c3', a: 'B0OTHER', sku: 'O-1', i: 50, c: 1, sp: 1, o: 0, s: 0, st: 'E' }];
  const NK = app({ ST: { ag: { SP: { rows: NR } }, terms: { SP: { from: '2026-11-03', to: '2026-12-02' } }, tgts: {}, ent: null, rec: null } });
  NK.run(`var NW = pkWhereRows({ brand: 'SP', asins: ['B0N'] });`);
  ok('the advertised-product report\'s dates: the search-term report\'s read with it (one nightly window)', NK.run(`JSON.stringify(pkAgSpan('SP'))`) === '{"from":"2026-11-03","to":"2026-12-02"}');
  ok('…a page\'s own report (a demo\'s): only its own dates, never the account\'s', NK.run(`pkAgSpan('SP', { rows: [] })`) === null && NK.run(`JSON.stringify(pkAgSpan('SP', { rows: [], from: '2026-11-01', to: '2026-11-30' }))`) === '{"from":"2026-11-01","to":"2026-11-30"}');
  const S1 = NK.run(`(() => { const W = pkWinBlocks(NW, pkAgSpan('SP'), { src: 'the daily figures', what: '30 d', from: '2026-11-03', to: '2026-12-02', m: pkFigs({ c: 31, sp: 29, s: 99, o: 3, u: 4 }) });
    return JSON.parse(JSON.stringify({ n: W.win.length, m: W.win[0].m, label: W.win[0].label, note: W.note, sum: pkSumFigs(NW.map(r => r.w)) })); })()`);
  ok('same dates: ONE block, and Numbers = Where it runs\' rows added up (393 + 607 impressions, 13 + 20 clicks, spend, ad sales, orders)', S1.n === 1 && ['i', 'c', 'sp', 's', 'o'].every(k => S1.m[k] === S1.sum[k])
    && S1.m.i === 1000 && S1.m.c === 33 && S1.m.sp === 29.75 && S1.m.s === 100 && S1.m.o === 3 && !S1.note, S1);
  ok('…the figure the report does not hold (units) from the daily figures of the same days, and the label says so', S1.m.u === 4
    && /^Ads · 30 d · 3 Nov–2 Dec · Amazon's advertised-product report \(Where it runs, added up\) · units from the daily figures \(the same days\)$/.test(S1.label), S1.label);
  ok('…its ratios from those totals (CTR 33 ÷ 1,000 = 3.3%, ACoS 29.75 ÷ 100)', Math.abs(S1.m.ctr - 3.3) < 1e-9 && Math.abs(S1.m.acos - 29.75) < 1e-9);
  const S2 = NK.run(`(() => { const W = pkWinBlocks(NW, pkAgSpan('SP'), { src: 'the daily figures', from: '2026-11-02', to: '2026-12-01', m: pkFigs({ c: 31, sp: 29, s: 99, o: 3, u: 4 }) });
    return JSON.parse(JSON.stringify({ labels: W.win.map(b => b.label), ms: W.win.map(b => b.m), note: W.note })); })()`);
  ok('different dates: two blocks, each its source and dates; the report\'s figures and the daily ones kept apart', S2.labels.length === 2 && /^Ads · 3 Nov–2 Dec · Amazon's advertised-product report/.test(S2.labels[0])
    && S2.labels[1] === 'Ads · 2 Nov–1 Dec · the daily figures' && S2.ms[0].i === 1000 && S2.ms[0].c === 33 && S2.ms[0].u === null && S2.ms[1].c === 31 && S2.ms[1].i === null, S2);
  ok('…and the screen says the dates differ', /^<b>Different dates:<\/b> the report covers 3 Nov–2 Dec, the daily figures 2 Nov–1 Dec — each block keeps its own days; no figure adds the two\.$/.test(S2.note), S2.note);
  const NH = NK.run(`(() => { const W = pkWinBlocks(NW, pkAgSpan('SP'), { src: 'the daily figures', from: '2026-11-02', to: '2026-12-01', m: pkFigs({ c: 31 }), na: { i: 'The daily figures hold no impressions' } });
    return pkNumbersHtml(W.win, { label: 'Last 7 days · 26 Nov–2 Dec · the daily figures', m: null, why: 'Not loaded' }, null, W.note); })()`);
  ok('pkNumbersHtml: the window\'s blocks in order, the note under them, then the 7 days; a missing figure says why', NH.indexOf('3 Nov–2 Dec · Amazon') < NH.indexOf('2 Nov–1 Dec · the daily') && NH.indexOf('2 Nov–1 Dec · the daily') < NH.indexOf('class="pk-nnote" role="note"')
    && NH.indexOf('pk-nnote') < NH.indexOf('Last 7 days') && /title="The daily figures hold no impressions"/.test(NH) && /title="The advertised-product report holds no units"/.test(NH) && /title="Not loaded"/.test(NH));
  ok('…one block passed as before still works (the other pages)', /<h5 class="pk-h5">Only<\/h5>/.test(NK.run(`pkNumbersHtml({ label: 'Only', m: pkFigs({ c: 1 }) }, null, null)`)));
  const NU = app({ ST: { ag: { SP: { rows: NR } }, terms: {}, tgts: {}, ent: null, rec: null } });
  const S3 = NU.run(`(() => { const W = pkWinBlocks(pkWhereRows({ brand: 'SP', asins: ['B0N'] }), pkAgSpan('SP'), { src: 'the daily figures', from: '2026-11-03', to: '2026-12-02', m: pkFigs({ c: 31 }) }); return JSON.parse(JSON.stringify({ l: W.win.map(b => b.label), note: W.note })); })()`);
  ok('the report\'s dates not stored: never merged (two blocks), "its dates are not stored" said', S3.l.length === 2 && /^Ads · its dates are not stored · Amazon's/.test(S3.l[0]) && /^<b>Dates not matched:<\/b> the report's dates are not stored with it, the daily figures cover 3 Nov–2 Dec — /.test(S3.note), S3);
  const S4 = NU.run(`(() => { const W = pkWinBlocks(null, null, { src: 'the daily figures', from: '2026-11-03', to: '2026-12-02', m: pkFigs({ c: 31 }) }); return JSON.parse(JSON.stringify({ l: W.win.map(b => b.label), note: W.note })); })()`);
  ok('no report loaded: the daily block alone, and why there are no impressions', S4.l.length === 1 && S4.l[0] === 'Ads · 3 Nov–2 Dec · the daily figures' && /not loaded on this screen \(Search Term Analysis loads it\)/.test(S4.note), S4);
  const S5 = NU.run(`(() => { const W = pkWinBlocks([], null, null); return JSON.parse(JSON.stringify({ l: W.win.map(b => b.label), m: W.win[0].m, note: W.note })); })()`);
  ok('…in no campaign of the report and no daily figures: one "not read" block, said so', S5.l.length === 1 && S5.m === null && /No row of Amazon's advertised-product report for it/.test(S5.note) && !/not loaded/.test(S5.note), S5);
  ok('one day: "3 Dec", not "3 Dec–3 Dec"', NK.run(`pkSpanTxt({ from: '2026-12-03', to: '2026-12-03' })`) === '3 Dec');
  const NR2 = app({ ST: { ag: { SP: { rows: NR } }, terms: { SP: { from: '2026-11-03', to: '2026-12-02' } }, tgts: {}, ent: null, rec: null } });
  NR2.run(`pkRecOpen({ key: 'n1', brand: 'SP', title: 'Ridhi White with White Scalloped 100% Cotton Throw Pillow Cover', where: { asins: ['B0N'] }, win: 'Window (advertised-product report, 30 d)', numbers: 'x' })`);
  ok('Where it runs\' window line carries the report\'s dates', /Window \(advertised-product report, 30 d\) · 3 Nov–2 Dec/.test(NR2.els.pkDrBody.innerHTML));
  ok('the drawer\'s title: the whole title, as text', NR2.els.pkDrTitle.textContent === 'Ridhi White with White Scalloped 100% Cotton Throw Pillow Cover');
  const cssK = fs.readFileSync(path.join(ROOT, 'src', 'styles.css'), 'utf8');
  ok('…and a product title in the drawer wraps whole (lists elsewhere keep one line)', /\.pk-dr-lead \.pk-ptitle,\.pk-sec-product \.pk-ptitle\{white-space:normal;overflow:visible;max-width:none;overflow-wrap:anywhere/.test(cssK)
    && /\.pk-ptitle\{[^}]*white-space:nowrap/.test(cssK));
  const SX = NK.run(`JSON.parse(JSON.stringify(pkWhereSum([{ w: pkFigs({ i: 393, c: 13, sp: 9.5, s: 30, o: 1 }) }, { w: pkFigs({ c: 90, sp: 70, s: 0, o: 0 }) }])))`);
  ok('Where it runs added up: a figure one row lacks stays "—" in the total, and so do its ratios (no CTR of 103 clicks over 393 impressions)', SX.i === null && SX.ctr === null && SX.c === 103 && SX.sp === 79.5 && SX.cpc !== null, SX);
  console.log('== Stage 4: a money tile\'s window and scope; "Why these differ" ==');
  {
    const K = app();
    ok('the window in words: settled / calendar with real dates, "today"', K.run(`[pkWinTxt('settled', '2026-10-25', '2026-11-23'), pkWinTxt('calendar', '2026-11-26', '2026-12-02'), pkWinTxt('today'), pkWinTxt('calendar', '', '')].join('|')`)
      === 'settled 25 Oct–23 Nov|calendar 26 Nov–2 Dec|today|calendar');
    ok('…one day reads as one day ("calendar 29 Nov", not "29 Nov–29 Nov")', K.run(`pkWinTxt('calendar', '2026-11-29', '2026-11-29')`) === 'calendar 29 Nov', K.run(`pkWinTxt('calendar', '2026-11-29', '2026-11-29')`));
    ok('settled only when the last day is 8+ days back (every sale in); calendar otherwise or when not known', K.run(`[pkWinKind('2026-11-25'), pkWinKind('2026-11-26'), pkWinKind('2026-12-02'), pkWinKind('')].join('|')`) === 'settled|calendar|calendar|calendar');
    ok('the brands: "both brands" for ALL or two, the brand\'s own name for one', K.run(`[pkBrandsTxt('ALL'), pkBrandsTxt(['SP', 'CPC']), pkBrandsTxt('SP'), pkBrandsTxt(['CPC']), pkBrandsTxt()].join('|')`) === 'both brands|both brands|Ridhi|CPC|both brands');
    const sc = K.run(`pkScope('settled 25 Oct–23 Nov', 'both brands', '', null)`);
    ok('the tag after a label: " · settled 25 Oct–23 Nov · both brands" in pk-scope, the empty parts left out; nothing when all are', sc === '<span class="pk-scope"> · settled 25 Oct–23 Nov · both brands</span>' && K.run(`pkScope('', null)`) === '');
    ok('a chip\'s own days on a second line', K.run(`pkChipDates('calendar', '2026-11-04', '2026-12-03')`) === '<small class="pk-chipd">calendar 4 Nov–3 Dec</small>');
    let calls = 0;
    K.calls = () => ++calls;
    const i = K.run(`pkWhyI('t-why', () => '<p>figures ' + calls() + '</p>', 'Why this differs from X')`);
    ok('the i: a focusable button-like span, its label said, the answer not worked out yet', /class="pk-why" role="button" tabindex="0" data-pkwhy="t-why" aria-haspopup="dialog" aria-label="Why this differs from X"/.test(i) && calls === 0, i);
    let stop = 0;
    const ev = sel => ({ target: { closest: s => (s === sel ? { dataset: { pkwhy: 't-why' }, focus() { G.active = 'i'; } } : null) }, preventDefault() { stop++; }, stopPropagation() { stop++; } });
    K.run('pkComingGuard')(ev('[data-pkwhy]'));
    const pop = K.els.pkWhyPop;
    ok('a click on it opens the answer, worked out then (the tile under it gets nothing)', stop === 2 && calls === 1 && !pop.classList.contains('hide') && /Why these differ/.test(pop.innerHTML) && /figures 1/.test(pop.innerHTML) && /data-pkwhyx/.test(pop.innerHTML));
    K.run('pkWhyKeys')({ key: 'Escape', target: { closest: () => null }, preventDefault() { stop++; }, stopPropagation() { stop++; } });
    ok('Esc closes it first (before a drawer under it), focus back on the i', pop.classList.contains('hide') && pop.innerHTML === '' && stop === 4 && G.active === 'i');
    K.run('pkWhyKeys')({ key: 'Enter', target: { closest: s => (s === '[data-pkwhy]' ? { dataset: { pkwhy: 't-why' } } : null) }, preventDefault() {}, stopPropagation() {} });
    ok('Enter on the i opens it again, the figures worked out anew', !pop.classList.contains('hide') && calls === 2 && /figures 2/.test(pop.innerHTML));
    K.run('pkComingGuard')({ target: { closest: () => null }, preventDefault() {}, stopPropagation() {} });
    ok('a click elsewhere closes it', pop.classList.contains('hide'));
    const L = K.run(`pkWhyHtml([['Page A · Tile', '$10', 'counts this'], ['Page B · Tile', '', 'counts that']], 'Same days.')`);
    ok('the answer: one line per figure — where, its figure, what it counts — and a closing line', /<li><b>Page A · Tile<\/b> <span class="pk-whyv">\$10<\/span> — counts this<\/li><li><b>Page B · Tile<\/b> — counts that<\/li>/.test(L) && /<p class="pk-whyf">Same days\.<\/p>/.test(L), L);
    const page = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8'), css4 = fs.readFileSync(path.join(ROOT, 'src', 'styles.css'), 'utf8');
    ok('the answer\'s box is on the page once (a dialog named by its heading), styled for light and dark from the theme\'s colours', (page.match(/id="pkWhyPop"/g) || []).length === 1 && /id="pkWhyPop" class="pk-whypop hide" role="dialog" aria-labelledby="pkWhyT"/.test(page)
      && /\.pk-whypop\{[^}]*background:var\(--card\)/.test(css4) && /\.pk-scope\{/.test(css4) && /\.pk-chipd\{/.test(css4) && !/!important/.test(css4.slice(css4.indexOf('.pk-scope{'), css4.indexOf('.pk-chipd{') + 200)));
    ok('one capture listener still catches the "coming" clicks and the i (two click listeners in all)', K.listeners.click.length === 2 && K.listeners.keydown.length === 2);
  }
  console.log('== Stage 5: one date range across the Ads pages, filters in the address, saved views ==');
  {
    const K = app();
    K.URLSearchParams = URLSearchParams; K.decodeURIComponent = decodeURIComponent;
    // A browser's storage and address, for this sandbox.
    K.run(`(() => { const mk = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
      globalThis.sessionStorage = mk(); globalThis.localStorage = mk();
      globalThis.location = { hash: '#st', pathname: '/', search: '' };
      globalThis.history = { state: null, replaceState: (s, t, u) => { location.hash = u.slice(u.indexOf('#')); } };
      globalThis.TAB_NOW = 'st'; globalThis.window = globalThis.window || {}; })()`);
    ok('the seven ranges, in order', K.run(`PK_RANGES.map(r => r[1]).join(' · ')`) === 'Yesterday · 7 days · 14 days · 30 days · 60 days · Last full week · 13 weeks');
    ok('a pick is kept for the visit; nothing or an unknown key reads as none', K.run(`[pkRangeGet(), (pkRangeSet('14'), pkRangeGet()), (pkRangeSet('9d'), pkRangeGet())].join('|')`) === '|14|14');
    const chips = K.run(`pkRangeChips({ cur: '30', of: k => k === '30' ? { attr: 'data-win="30"', from: '2026-10-14', to: '2026-11-12', kind: 'settled' } : k === '7' ? { attr: 'data-win="7"', from: '2026-11-26', to: '2026-12-02' } : k === '14' ? { off: 'needs the backend', soon: 'coming soon' } : null })`);
    ok('the chips: every key drawn; one on the page keeps its own attribute and shows its days; the rest disabled, saying why',
      (chips.match(/<button/g) || []).length === 7 && /data-win="30" data-pkr="30" aria-pressed="true">30 days<small class="pk-chipd">settled 14 Oct–12 Nov<\/small>/.test(chips)
      && /data-win="7" data-pkr="7" aria-pressed="false">7 days<small class="pk-chipd">calendar 26 Nov–2 Dec<\/small>/.test(chips)
      && /disabled aria-disabled="true" title="14 days \(19 Nov–2 Dec\): needs the backend">14 days<small>coming soon<\/small>/.test(chips)
      && /title="Yesterday \(2 Dec\): not on this page">Yesterday<small>2 Dec<\/small>/.test(chips), chips);
    ok('each range\'s calendar days to yesterday (today 3 Dec 2026, a Thursday): Yesterday · 7 · 60 days · the last full Sunday–Saturday week · 13 full weeks',
      K.run(`['y', '7', '60', 'lw', '13w'].map(k => pkRangeDays(k, '2026-12-03')).map(d => d.from + '..' + d.to).join(' ')`) === '2026-12-02..2026-12-02 2026-11-26..2026-12-02 2026-10-04..2026-12-02 2026-11-22..2026-11-28 2026-08-30..2026-11-28');
    ok('a page opening adopts the shared range when it has it, and only then', K.run(`(() => { pkRangeSet('7'); let got = ''; const a = pkRangeAdopt('30', k => k !== '60', k => { got = k; }); const b = pkRangeAdopt('7', () => true, () => { got = 'again'; }); pkRangeSet('60'); const c = pkRangeAdopt('30', k => k !== '60', () => { got = 'no'; }); return [a, b, c, got].join('|'); })()`) === 'true|false|false|7');
    // The address.
    K.run(`pkHashSet('st', { brand: 'SP', win: '7', q: 'table runner', min: '', on: false })`);
    ok('filters go into the address after the screen ("#st?brand=SP&win=7&q=table+runner"), empty ones left out', K.run('location.hash') === '#st?brand=SP&win=7&q=table+runner', K.run('location.hash'));
    ok('…and come back from it for that screen only', JSON.stringify(K.run(`pkHashGet('st')`)) === JSON.stringify({ brand: 'SP', win: '7', q: 'table runner' }) && JSON.stringify(K.run(`pkHashGet('ngram')`)) === '{}');
    K.run(`TAB_NOW = 'plc'; pkHashSet('st', { brand: 'CPC' })`);
    ok('…never written while another screen is open', K.run('location.hash') === '#st?brand=SP&win=7&q=table+runner');
    K.run(`TAB_NOW = 'st'; pkHashSet('st', {})`);
    ok('…no filters: the screen alone', K.run('location.hash') === '#st');
    // Saved views.
    K.run(`globalThis.VIEW = { brand: 'ALL' }; pkViewPage('st', { get: () => Object.assign({}, VIEW), set: o => { VIEW = Object.assign({}, o); } });`);
    K.run(`VIEW = { brand: 'SP', win: '7' }; window.prompt = () => 'Ridhi, last week'; pkViewSaveAsk('st'); VIEW = { brand: 'CPC' }; window.prompt = () => ''; pkViewSaveAsk('st');`);
    ok('Save view: the filters on screen under the name typed; nothing typed → "View 2"', K.run(`pkViewsOf('st').map(v => v.name + '=' + JSON.stringify(v.s)).join(' ; ')`) === 'View 2={"brand":"CPC"} ; Ridhi, last week={"brand":"SP","win":"7"}', K.run(`JSON.stringify(pkViewsOf('st'))`));
    ok('…a saved view picked from the menu applies its filters', K.run(`(pkViewPick('st', 'v:Ridhi, last week'), JSON.stringify(VIEW))`) === '{"brand":"SP","win":"7"}');
    const menu = K.run(`pkViewsHtml('st')`);
    ok('…the menu lists them, with a Delete for each; Save view beside it', /<option value="">Saved views \(2\)<\/option><option value="v:View 2">View 2<\/option><option value="v:Ridhi, last week">Ridhi, last week<\/option><optgroup label="Delete">/.test(menu) && /data-pkviewsave="st"/.test(menu), menu);
    K.run(`pkViewPick('st', 'd:View 2')`);
    ok('…deleting one leaves the others', K.run(`pkViewsOf('st').map(v => v.name).join()`) === 'Ridhi, last week');
    K.run(`for (let i = 0; i < 12; i++) { VIEW = { n: i }; pkViewSave('st', 'v' + i); }`);
    ok('ten at most per page: the eleventh is refused ("full"), the button disabled', K.run(`pkViewsOf('st').length`) === 10 && K.run(`pkViewSave('st', 'one more')`) === 'full' && /disabled title="Ten views saved: delete one first"/.test(K.run(`pkViewsHtml('st')`)));
    ok('no storage (private mode): nothing saved, nothing breaks', K.run(`(() => { const s = localStorage; localStorage = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }; const r = [pkViewsOf('st').length, pkViewSave('st', 'x')]; localStorage = s; return r.join('|'); })()`) === '0|false');
  }
  console.log('== Stage 6: one page layout — header, data line, tiles, cards, the table frame, footer ==');
  {
    const K = app();
    K.run(`(() => { const m = new Map(); globalThis.localStorage = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; })()`);
    const pages = ['trends', 'ppcn', 'yoy', 'weekly', 'st', 'ngram', 'plc', 'daypart', 'invguard', 'deals', 'ppch', 'reimb', 'rbclaim', 'reimbShip'];
    ok('fourteen pages, each with its title and the question it answers', JSON.stringify(K.run('Object.keys(PK_PAGES)')) === JSON.stringify(pages)
      && K.run(`PK_PAGES.trends.q`) === 'Where is ad money being lost this week?' && K.run(`PK_PAGES.rbclaim.q`) === 'What can be claimed today, and what expires soon?'
      && K.run(`PK_PAGES.weekly.q`) === 'How do ads and organic split by product?' && pages.every(p => K.run(`!!(PK_PAGES['${p}'].t && PK_PAGES['${p}'].q && PK_PAGES['${p}'].how)`)));
    const h = K.run(`pkHeader('st')`);
    ok('the header: the title, the question, How Sellora decides', /<h2 class="pk-title">Search Term Analysis<\/h2><p class="pk-q">Which search terms to negate, lower, pause, add or raise\?<\/p>/.test(h)
      && /data-pkhow="st"[^>]*>How Sellora decides<\/button>/.test(h), h);
    ok('…no header for a page the kit does not know', K.run(`pkHeader('nope')`) === '');
    const f = K.run(`pkFooter('rbclaim')`), f0 = K.run(`pkFooter('ppch')`);
    ok('the footer: what is coming (and what it waits for), How Sellora decides again', /<b>Coming<\/b><ul><li>Removals, Disposals and Returns: need Amazon&#39;s removal order, disposal and customer returns reports/.test(f)
      && /data-pkhow="rbclaim"/.test(f) && /nothing on the way for this page/.test(f0), f);
    // How Sellora decides: the page's own explainer when it has one; the kit's text in the pop-over when not.
    let clicked = 0;
    K.els.stLegendBtn = Object.assign(K.$('stLegendBtn'), { click() { clicked++; } });
    ok('How Sellora decides on a page with its own explainer: that one opens', K.run(`pkHowOpen('st')`) === true && clicked === 1);
    K.run(`pkHowOpen('ppch')`);
    ok('…on a page with none: the kit\'s text, titled with the page', /What did we change|Every change made from Sellora/.test(K.els.pkWhyPop.innerHTML) && K.els.pkWhyT && /How Sellora decides · PPC History/.test(K.els.pkWhyT.textContent || ''), K.els.pkWhyPop.innerHTML.slice(0, 200));
    // The data line.
    const now = Date.parse('2026-12-04T12:00:00Z');
    const dl = K.run(`pkDataLine([{ name: 'Stock', at: ${now - 3 * 3600e3}, txt: '4 Dec, 09:00' }, { name: 'Ad reports', at: ${now - 30 * 3600e3}, txt: '3 Dec, 06:00', note: 'the nightly job may be stuck' }, { name: 'Ledger', at: '' }], { now: ${now} })`);
    ok('the data line: one line, each source with its time and a dot', /<span class="pk-dl-h">Data<\/span><span class="pk-dsrc" title="Stock: up to date"><i class="pk-dot" aria-hidden="true"><\/i>Stock <b>4 Dec, 09:00<\/b><\/span>/.test(dl), dl);
    ok('…a source over 24 h old: red (is-old), counted ("1 over 24 h old"), its note under Details', /<span class="pk-dsrc is-old" title="Ad reports: over 24 h old">/.test(dl) && /1 over 24 h old/.test(dl)
      && /<details class="pk-dl-more"><summary>Details<\/summary>[\s\S]*<b>Ad reports<\/b> 3 Dec, 06:00 — the nightly job may be stuck/.test(dl) && /pk-dline has-old/.test(dl));
    ok('…a source not read yet: grey, "not read yet"', /<span class="pk-dsrc is-none" title="Ledger: not read yet"><i class="pk-dot" aria-hidden="true"><\/i>Ledger <b>not read yet<\/b>/.test(dl));
    ok('…exactly 24 h: not old yet; a source that failed: red', !/is-old/.test(K.run(`pkDataLine([{ name: 'A', at: ${now - 24 * 3600e3}, txt: 'x' }], { now: ${now} })`))
      && /pk-dsrc is-old/.test(K.run(`pkDataLine([{ name: 'A', bad: true }], { now: ${now} })`)));
    // Stage 6: a source's own age limit (a report uploaded weekly) and "not connected".
    const wk = K.run(`pkDataLine([{ name: 'Ledger', at: ${now - 3 * 864e5}, txt: 'to 1 Dec', oldH: 168 }, { name: 'Shipments', at: ${now - 8 * 864e5}, txt: 'to 26 Nov', oldH: 168 }, { name: 'Payouts', none: true, txt: 'not connected' }], { now: ${now} })`);
    ok('…its own age limit (oldH 168): 3 days green, 8 days red "over 7 days old", counted "1 out of date"', /<span class="pk-dsrc" title="Ledger: up to date">/.test(wk)
      && /<span class="pk-dsrc is-old" title="Shipments: over 7 days old">/.test(wk) && /<span class="pk-dl-old">1 out of date<\/span>/.test(wk), wk);
    ok('…not connected: grey, its own words, never counted old', /<span class="pk-dsrc is-none" title="Payouts: not connected"><i class="pk-dot" aria-hidden="true"><\/i>Payouts <b>not connected<\/b>/.test(wk)
      && !/is-old" title="Payouts/.test(K.run(`pkDataLine([{ name: 'Payouts', none: true, at: ${now - 9 * 864e5}, txt: 'not connected' }], { now: ${now} })`)));
    ok('…a 24 h source late beside it: still "over 24 h old" when only 24 h limits are late', /1 over 24 h old/.test(K.run(`pkDataLine([{ name: 'A', at: ${now - 30 * 3600e3}, txt: 'x' }, { name: 'B', at: ${now - 3 * 864e5}, txt: 'y', oldH: 168 }], { now: ${now} })`)));
    // Tiles and cards.
    const tl = K.run(`pkTiles([1, 2, 3, 4, 5, 6, 7].map(i => ({ label: 'T' + i, value: '$' + i, attr: 'data-box="b' + i + '"', tone: i === 1 ? 'loss' : 'info', on: i === 2 })))`);
    ok('tiles: six at most, each a button with the page\'s own filter attribute; the one on pressed', (tl.match(/<button/g) || []).length === 6 && /pk-tiles pk-tiles-6/.test(tl)
      && /class="pk-tile pk-loss" data-box="b1" aria-pressed="false"><span class="pk-tile-l">T1<\/span><b class="pk-tile-v">\$1<\/b>/.test(tl) && /pk-tile pk-info on" data-box="b2" aria-pressed="true"/.test(tl) && !/T7/.test(tl), tl.slice(0, 300));
    ok('…no value: "—", never 0', /<b class="pk-tile-v">—<\/b>/.test(K.run(`pkTiles([{ label: 'X', value: null }])`)));
    const cd = K.run(`pkCards([{ title: 'Pause 3 ads', sub: 'Ridhi', body: '<p>b</p>', acts: '<button>Do</button>', tone: 'loss' }])`);
    ok('cards: head, body, actions; none: the empty state', /<article class="pk-card pk-loss"><header class="pk-card-h"><b>Pause 3 ads<\/b><small>Ridhi<\/small><\/header><div class="pk-card-b"><p>b<\/p><\/div><footer class="pk-card-a"><button>Do<\/button><\/footer><\/article>/.test(cd)
      && /pk-state pk-empty/.test(K.run(`pkCards([], { empty: 'No cards' })`)));
    // The table's frame.
    const srt = K.run(`[5, null, 2, '', NaN, 9, '—'].sort((a, b) => pkSortCmp(a, b, 1)).map(String).join()`), srd = K.run(`[5, null, 2, '', NaN, 9].sort((a, b) => pkSortCmp(a, b, -1)).map(String).join()`);
    ok('sort: empty values last going up and going down', /^2,5,9,/.test(srt) && /^9,5,2,/.test(srd) && srt.split(',').slice(3).every(v => ['null', '', 'NaN', '—'].includes(v)), srt + ' | ' + srd);
    ok('…text sorts as people read it ("Item 2" before "Item 10")', K.run(`['Item 10', 'Item 2'].sort((a, b) => pkSortCmp(a, b, 1)).join()`) === 'Item 2,Item 10');
    ok('"Showing 50 of 2,414"; all of them: "Showing all 38"', K.run(`pkShowing(50, 2414)`) === 'Showing 50 of 2,414' && K.run(`pkShowing(38, 38, 'rows')`) === 'Showing all 38 rows');
    ok('500 rows or fewer: no pages (the page\'s own Show more)', K.run(`pkPage(500, 0).on`) === false && K.run(`pkPager(500, 0)`) === '');
    const pg = K.run(`pkPage(2414, 2)`), pgr = K.run(`pkPager(2414, 2, 'search terms')`);
    ok('past 500: pages of 500 (page 3 of 5 = rows 1,001–1,500)', pg.on && pg.pages === 5 && pg.from === 1000 && pg.to === 1500 && /Rows 1,001–1,500 of 2,414 search terms · 500 a page/.test(pgr)
      && /data-pkpg="1"[^>]*>‹ Previous/.test(pgr) && /data-pkpg="2" aria-current="page">3<\/button>/.test(pgr) && /data-pkpg="3"[^>]*>Next ›/.test(pgr), pgr);
    ok('…a page past the end is the last; the last page\'s Next is off', K.run(`pkPage(2414, 99).page`) === 4 && /data-pkpg="5" disabled>Next ›/.test(K.run(`pkPager(2414, 4)`)));
    // The table kit: a table drawn by the page (a heading row, a row, a row with a cell over three columns); the picker; each
    // cell marked by the columns it really covers.
    K.run(`(() => {
      const cl = () => { const s = new Set(); return { add: (...k) => k.forEach(x => s.add(x)), remove: (...k) => k.forEach(x => s.delete(x)), contains: k => s.has(k), toggle: (k, on) => { if (on === undefined ? !s.has(k) : on) s.add(k); else s.delete(k); }, get value() { return [...s].join(' '); } }; };
      const cell = (t, span) => ({ textContent: t, getAttribute: () => null, colSpan: span || 1, rowSpan: 1, dataset: {}, style: {}, classList: cl(), getBoundingClientRect: () => ({ width: 240 }) });
      globalThis.__mk = names => {
        const hr = { children: names.map(n => cell(n)) };
        const r1 = { children: names.map(n => cell('v-' + n)) };
        const r2 = { children: [cell('Total'), cell('wide', 3), ...names.slice(4).map(n => cell('t-' + n))] };
        const t = $('xTable'); t.classList = cl(); t.rows = [hr, r1, r2]; t.querySelector = s => (/^thead$/.test(s) ? { rows: [hr] } : null);
        return t;
      };
      __mk(['Product', 'Spend', 'Sales ▼', 'ACoS', 'Action']);
    })()`);
    const X = () => K.els.xTable, cls = (r, i) => X().rows[r].children[i].classList.value;
    let r = K.run(`pkTableKit('xTable', { page: 'xp', act: true, picker: 'xCols' })`);
    ok('the frame: sticky header and first column (pk-tbl), the action column too (pk-tbl-act); a name without its sort arrow', X().classList.contains('pk-tbl') && X().classList.contains('pk-tbl-act')
      && r.heads.join() === 'Product,Spend,Sales,ACoS,Action');
    const pick = K.els.xCols.innerHTML;
    ok('the column picker: every column but the first and the action column, ticked', /data-pkcolh="Spend" checked/.test(pick) && /data-pkcolh="ACoS" checked/.test(pick) && !/data-pkcolh="Product"/.test(pick) && !/data-pkcolh="Action"/.test(pick), pick);
    K.run(`pkColsSet('xp', ['Sales', 'Action', 'Product'])`);
    r = K.run(`pkTableKit('xTable', { page: 'xp', act: true, picker: 'xCols' })`);
    ok('…a column taken off: its cells hidden (pk-colx), kept in this browser; the action and first column never hidden', r.hide.join() === '2' && /pk-colx/.test(cls(0, 2)) && /pk-colx/.test(cls(1, 2))
      && !/pk-colx/.test(cls(0, 0)) && !/pk-colx/.test(cls(0, 4)) && K.run(`JSON.parse(localStorage.getItem('sellora.cols.xp')).join()`) === 'Sales,Action,Product' && /1 hidden/.test(K.els.xCols.innerHTML), r);
    ok('…a cell over three columns, one of them hidden: two columns wide, still shown; the cell after it is the right one', X().rows[2].children[1].colSpan === 2 && !/pk-colx/.test(cls(2, 1)) && !/pk-colx/.test(cls(2, 2)));
    K.run(`pkColsSet('xp', [])`);
    r = K.run(`pkTableKit('xTable', { page: 'xp', act: true })`);
    ok('…all shown again: nothing hidden, the wide cell three columns again', r.hide.length === 0 && !/pk-colx/.test(cls(0, 2)) && X().rows[2].children[1].colSpan === 3);
    // An action column in the middle (Search Term Analysis's Next step): never hidden, pinned just after the first column.
    K.run(`__mk(['Search term', 'Verdict', 'Next step', 'Spend', 'ACoS'])`);
    K.run(`pkColsSet('xs', ['Next step', 'Spend'])`);
    r = K.run(`pkTableKit('xTable', { page: 'xs', act: ['Next step'], picker: 'xCols' })`);
    ok('an action column by name, in the middle: never hidden, not in the picker, pinned at the first column\'s width (pk-pin)', r.pin.join() === '2' && r.hide.join() === '3' && /pk-pin/.test(cls(0, 2)) && X().rows[0].children[2].style.left === '240px'
      && /pk-pin/.test(cls(1, 2)) && !/data-pkcolh="Next step"/.test(K.els.xCols.innerHTML) && !X().classList.contains('pk-tbl-act'), r);
    ok('…a row whose wide cell covers it: not pinned (the cell spans it), the cells after it in their own columns', !/pk-pin/.test(cls(2, 1)) && X().rows[2].children[1].colSpan === 2 && /pk-colx/.test(cls(2, 2)) === false);
    ok('no table on screen (a page not drawn yet): nothing done, no error', K.run(`pkTableKit('nope', { page: 'xp' })`) === null || K.run(`pkTableKit('nope', { page: 'xp' }).heads.length`) === 0);
    const src = fs.readFileSync(path.join(APP, 'core', 'page-kit.js'), 'utf8');
    ok('the kit wires How Sellora decides and the column ticks once (pkClick / pkChange)', /closest\('\[data-pkhow\]'\)/.test(src) && /closest\('\[data-pkcol\]'\)/.test(src) && /closest\('\[data-pkcolall\]'\)/.test(src));
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
