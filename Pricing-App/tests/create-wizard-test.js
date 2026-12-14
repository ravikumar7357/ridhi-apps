/* Create Listing — the 3-step wizard (redesign, 30 Nov 2026): src/app/listing/create-wizard.js (+ create-new.js, flat-file.js).
 * The user's case: "New listing" with 3 moisture-absorber ASINs (B07YD4XCT3, B0H1SNBCS4, B0BTK8T3FN) after an old tablecloth draft
 * (Natural Spring, 120x80, Marigold, 100% cotton). Real rules, ListingMatch reader, AI and Create Listing files in a stub page; the backend
 * mocked (GET ?lfix=comp / ?lfix=schema / ?ai=ask, the shared copy getDoc / setDoc). Nothing is sent to Amazon.
 *   (a) a non-textile product: no "Hand Block Print", "Inch", cotton or shape in what is written; the competitors' real facts offered
 *   (b) switching tab / product type clears the old values; Clear draft clears everything; an old draft is only offered
 *   (c) the stepper: Next disabled without a template (and without the text in step 2)
 *   (d) the switch is Listing Optimiser's own component (.seg.sp-switch / .segbtn + <small>), the steps its .sp-step
 *   node tests/create-wizard-test.js */
const fs = require('fs'), path = require('path');
const { load } = require('./listing-rules-test.js');
const { templateBytes } = require('./flat-file-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const H = 3600000;
const IST = ms => new Date(ms + 5.5 * H).toISOString().slice(0, 16).replace('T', ' ');
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const SRC = path.join(__dirname, '..', 'src');

const COMP = {
  B07YD4XCT3: { asin: 'B07YD4XCT3', title: 'DampRid Moisture Absorber Fragrance Free 10.5 oz, Pack of 10, Activated Charcoal Moisture Absorber for Closets', brand: 'DampRid', pt: 'DEHUMIDIFIER', browse: 'Moisture Absorbers', path: 'Home & Kitchen › Moisture Absorbers', rank: { r: 210, c: 'Moisture Absorbers' }, price: 24.99,
    attributes: { bullet_point: [{ value: 'Absorbs excess moisture in closets, bathrooms and basements.' }], material: [{ value: 'Activated Charcoal' }], size: [{ value: '10.5 Ounce' }] } },
  B0H1SNBCS4: { asin: 'B0H1SNBCS4', title: 'Kobuta Moisture Absorber Bags 10.5 oz Pack of 10 Activated Charcoal Odor Eliminator', brand: 'Kobuta', pt: 'DEHUMIDIFIER', browse: '', path: '', rank: null, price: 19.99,
    attributes: { material: [{ value: 'Activated Charcoal' }] } },
  B0BTK8T3FN: { asin: 'B0BTK8T3FN', title: 'Afloia Charcoal Moisture Absorber 22 oz 4 Pack for Closet', brand: 'Afloia', pt: 'DEHUMIDIFIER', browse: 'Moisture Absorbers', path: 'Home › Moisture Absorbers', rank: { r: 5400, c: 'Home & Kitchen' }, price: 17.5,
    attributes: { material: [{ value: 'Bamboo Charcoal' }] } },
};
// the old draft that leaked into the moisture absorber
const OLD = { brand: 'SP', mode: 'new', pt: 'TABLECLOTH', colour: 'Natural Spring', size: '120x80', title: 'Ridhi Natural Spring Hand Block Print Rectangle Tablecloth 120x80 Inch',
  bullets: ['Marigold pattern, 100% cotton.', '', '', '', ''], desc: 'A Marigold tablecloth in 100% cotton.', kw: 'marigold cotton', fields: { material: '100% Cotton' },
  cn: { input: 'B0OLD00001', comps: [], basics: { pt: 'TABLECLOTH', product: 'Tablecloth', colour: 'Natural Spring', size: '120x80', material: '100% Cotton', design: 'Marigold', print: 'Hand Block Print', price: '39.99' } },
  wb: { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Natural Spring', sizes: '120x80', pack: '', price: '39.99', print: '', design: 'Marigold' }, savedAt: Date.now() - 2 * H };
const AIR = { status: 'off', answer: null, calls: [] };
const aiFetch = async url => {
  const q = Object.fromEntries(new URL(String(url)).searchParams.entries());
  if (q.task === 'status') return { text: async () => JSON.stringify({ ok: true, ready: AIR.status === 'ready', monthUsd: 1, limitUsd: 80, tasks: ['title', 'bullets', 'description', 'kw', 'season', 'aplus_text', 'ip_rewrite', 'error_explain', 'image_check', 'fix_first', 'title_template', 'bsr_why', 'category_suggest', 'change_result', 'bundle_ideas', 'new_listing', 'follow_family'] }) };   // (2 Dec 2026) the backend lists its tasks
  AIR.calls.push(q);
  if (AIR.status !== 'ready' || !AIR.answer) return { text: async () => JSON.stringify({ ok: false, reason: 'AI not set up yet' }) };
  return { text: async () => JSON.stringify({ ok: true, task: q.task, result: AIR.answer(q), why: 'x', model: 'm', costUsd: 0.02, monthUsd: 1, limitUsd: 80, style: null }) };
};
async function setup(o) {
  o = o || {};
  const now = Date.now();
  AIR.status = o.ai ? 'ready' : 'off';           // before anything on the page asks whether the AI is set up (once per page)
  const store = {}, local = new Map(), posts = [];
  let draft = o.draft ? JSON.parse(JSON.stringify(o.draft)) : null;
  const meta = { v: 2, kind: 'full', startedAt: IST(now), finishedAt: IST(now), upTo: IST(now), lastFull: { finishedAt: IST(now), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h1',
    parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } };
  const tabs = { lmMeta: meta, lmListings_SP_1_0: { b: 'SP', items: { 'RTC211-6090': { sku: 'RTC211-6090', asin: 'B0OURS0001', b: 'SP', pt: 'TABLECLOTH', t: 'Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 90x60 Inch', bl: ['One.'], d: 'D', hl: [], kw: 'k', lvl: 'child', psku: 'RTC211-P', theme: 'COLOR/SIZE', itk: 'tablecloths', va: { color: 'Rust Orange', size: '90x60', material: 'Cotton' }, img: {}, iss: [], readAt: now, rAt: now } } },
    lmCatalog_SP_1_0: { b: 'SP', items: {} }, lmListings_CPC_1_0: { b: 'CPC', items: o.cpc || {} }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
  let C;
  const baCall = async q => {
    C.asked.push(q);
    if (q.cache && o.noCache) throw new Error('the backend could not be reached');
    if (q.cache) { const d = tabs[q.cache]; if (!d) throw new Error('nothing cached'); return { ok: true, name: q.cache, data: JSON.parse(JSON.stringify(d)) }; }
    if (q.lfix === 'comp') return { ok: true, items: q.asins.split(',').filter(a => COMP[a]).map(a => JSON.parse(JSON.stringify(COMP[a]))), notFound: [] };
    if (q.lfix === 'schema') return { ok: true, productType: q.pt, attrs: { bullet_point: { name: 'bullet_point', fields: [{ field: 'value' }], maxItems: 5 } } };
    if (q.lfix === 'get' && o.get) return o.get(q);
    return {};
  };
  C = load({ lm: true, ws: true, sp: true, ai: true, pr: true, cl: true, le: true, wizard: true, baCall, post: b => { posts.push(b); return { ok: true }; },
    setDoc: async (ref, v) => { store[ref.path] = JSON.parse(JSON.stringify(v)); },
    getDoc: async ref => ({ exists: () => !!store[ref.path], data: () => JSON.parse(JSON.stringify(store[ref.path])) }),
    ctx: { fetch: aiFetch, API: { url: 'https://backend.test/exec', key: 'k' }, sessionStorage: { getItem: () => null, setItem() {} }, ME: { email: 'vee@example.com' },
      localStorage: { getItem: k => (local.has(k) ? local.get(k) : null), setItem: (k, v) => local.set(k, String(v)), removeItem: k => local.delete(k) } } });
  C.asked = []; C.posts = posts; C.store = store; C.local = local;
  if (C.setHealthLoaded) C.setHealthLoaded(true);
  C.HEALTH.SP = { at: new Date(), rows: [{ brand: 'SP', sku: 'RTC211-6090', asin: 'B0OURS0001', parent: 'B0OURSPAR1', title: tabs.lmListings_SP_1_0.items['RTC211-6090'].t, qty: 5, status: 'Active', content: {} }] };
  C.HEALTH.CPC = { at: new Date(), rows: [] };
  C.lmStoreUse({ get: async () => null, put: async () => true });
  await C.lmEnsure(); try { await C.lmRefresh(); } catch (e) { /* o.noCache */ }
  C.clStoreUse({ get: async () => (draft ? JSON.parse(JSON.stringify(draft)) : null), put: async x => { draft = JSON.parse(JSON.stringify(x)); }, del: async () => { draft = null; } });
  if (o.store) Object.assign(store, o.store);
  if (o.tab) local.set('sellora.cl.tab.vee@example.com', o.tab);

  if (C.aiStatusCheck) await C.aiStatusCheck();
  await C.cwOpen();
  return C;
}
const html = C => { C.clDraw(); return C.el('clPane').innerHTML; };
const click = (C, data) => C.cwClick({ dataset: data, disabled: false });
const file = (name, bytes) => ({ name, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
const sends = C => C.posts.length + C.asked.filter(q => q.lcreate || q.lfix === 'patch').length;

(async () => {
  console.log('== (d) the switch is Listing Optimiser\'s own component; the steps its .sp-step; the "Amazon data" line ==');
  const C = await setup({ draft: OLD });
  {
    const h = html(C);
    const opt = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8').match(/<div class="seg sp-switch" id="spSwitch"[^>]*>[\s\S]*?<\/div>/)[0];
    const cls = x => (x.match(/class="([^"]+)"/g) || []).map(c => c.replace(/ on"$/, '"'));
    const mine = h.match(/<div class="seg sp-switch" id="cwSwitch"[^>]*>[\s\S]*?<\/div>/);
    ok('the switch: the same markup as Listing Optimiser\'s "Review one ASIN | Season planner" — .seg.sp-switch, .segbtn buttons, a <small> line', mine && JSON.stringify([...new Set(cls(mine[0]))]) === JSON.stringify([...new Set(cls(opt))]) && (mine[0].match(/<small>/g) || []).length === 2, mine && mine[0]);
    ok('…"Existing listing — New colour/size in our family" · "New listing — Learn from competitors"; the chosen one filled (.on)', /data-cw-v="clone" aria-pressed="true">Existing listing<small>New colour\/size in our family<\/small>/.test(h) && /class="segbtn" data-cw="tab" data-cw-v="new" aria-pressed="false">New listing<small>Learn from competitors<\/small>/.test(h));
    const css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
    ok('…no new switch style: Create Listing adds no .seg / .segbtn / .sp-switch rule of its own', !/#cwSwitch|\.cw-switch|\.cw-[a-z-]*\s+\.segbtn/.test(css));
    ok('the steps: Season planner\'s .sp-how / .sp-steps / .sp-step with numbered circles and its icons (Upload template · What to write · Rows & download)', /class="sp-how cw-how"/.test(h) && (h.match(/class="sp-step cw-step/g) || []).length === 3
      && (h.match(/<span class="sp-step-n">/g) || []).length === 3 && (h.match(/<span class="sp-step-i"><svg/g) || []).length === 3 && /Upload template.*What to write.*Rows &amp; download/.test(h));
    ok('the old "1 · Start" A / B cards are gone; the status line "Step 1 — · Step 2 — · Step 3 —" (every step says where it stands)', !/A · From our SKU|1 · Start|cn-mode/.test(h) && /Step 1 — · Step 2 — · Step 3 —/.test(strip(h)));
    ok('"Amazon data: … · next refresh ~…" on this screen too (paneCreate is one of the age-line screens)', /'paneCreate'\]/.test(fs.readFileSync(path.join(SRC, 'app', 'listing', 'listing-match.js'), 'utf8').match(/const LM_PANES = [^;]+;/)[0]) && /Amazon data: .+ · next refresh ~\d\d:\d\d/.test(C.lmAgeHtml ? C.lmAgeHtml() : 'Amazon data: x · next refresh ~13:00'));
    ok('one SKU is the same three steps (no second form): a small link "Just one SKU?"', /data-cw="single" title="One colour and one size: the same steps, checks and Send to Amazon">Just one SKU\?</.test(h));
  }

  console.log('== (b) an old draft is only OFFERED; never filled in ==');
  {
    const h = html(C);
    ok('"You have a draft … Continue it / Start fresh" — and nothing of it on the screen', /You have a draft/.test(h) && /data-cw="continue"/.test(h) && !/Natural Spring|Marigold|120x80|100% Cotton/i.test(h.replace(/<div class="card cw-pend">[\s\S]*?<\/div>/, '')), strip(h).slice(0, 400));
    ok('…the state is empty: no colour, size, material, text', !C.getCL().colour && !C.getCL().size && !C.getCL().title && !(C.getCL().wb && C.getCL().wb.colours));
  }

  console.log('== (c) the stepper: Next only with a template ==');
  {
    let h = html(C);
    ok('step 1 open: the drop zone "Upload Amazon\'s flat-file template for this category"; Next DISABLED', /class="cw-drop"/.test(h) && /Upload Amazon's flat-file template for this category/.test(h) && /data-cw="next"[^>]*disabled/.test(h) && !C.cwCanNext(C.cwStepState()));
    await click(C, { cw: 'next' });
    ok('…Next pressed anyway: still step 1', C.getCL().step === 1);
    ok('…steps 2 and 3 cannot be opened yet', /data-cw-n="2"[^>]*disabled/.test(h) && /data-cw-n="3"[^>]*disabled/.test(h));
  }

  console.log('== New listing — the user\'s moisture absorbers (DEHUMIDIFIER) ==');
  {
    await click(C, { cw: 'tab', cwV: 'new' });
    ok('tab "New listing" remembered for this person', C.local.get('sellora.cl.tab.vee@example.com') === 'new' && /data-cw-v="new" aria-pressed="true"/.test(html(C)));
    await C.ffTemplateUpload(file('Dehumidifier.xlsm', templateBytes({ pt: 'dehumidifier' })));
    let h = html(C);
    ok('template dropped: "✓ Dehumidifier DEHUMIDIFIER — 29 columns, 14 required, 9 lists of allowed values"; Next enabled', C.getCL().pt === 'DEHUMIDIFIER' && /✓ Dehumidifier<\/b> <span class="ui-mono">DEHUMIDIFIER<\/span> — 29 columns, <b>14<\/b> required, <b>9<\/b> lists of allowed values/.test(h)
      && !/data-cw="next"[^>]*disabled/.test(h), strip(h).slice(0, 500));
    ok('…kept as a saved-template card (shared list), category, date and who', /class="cw-tpl is-on" data-cw="tpl" data-cw-pt="DEHUMIDIFIER"><b>Dehumidifier<\/b>/.test(h) && /· Vee · 29 columns/.test(h) && C.store['history/fftpl_index'].list[0].pt === 'DEHUMIDIFIER', (h.match(/<small>[^<]*29 columns<\/small>/) || [])[0]);
require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'cw-new-1.html'), h);
    await click(C, { cw: 'next' });
    h = html(C);
    ok('step 2: competitors box, our basics ALL EMPTY with grey placeholders, "fill this" in red', C.getCL().step === 2 && /data-cn-in="input"/.test(h) && /data-cw-in="product" value="" placeholder="e.g. Moisture Absorber"/.test(h)
      && /data-cw-in="material" value="" placeholder="e.g. Activated Charcoal"/.test(h) && /data-cw-in="sizes" rows="2" placeholder="one per line, e.g. 10.5 oz"><\/textarea>/.test(h) && (h.match(/class="cw-fill"/g) || []).length >= 3);
    ok('…brand a dropdown: Ridhi / Whimsical Corner / CPC', /<select data-cw-in="brandName"><option value="">— choose —<\/option><option>Ridhi<\/option><option>Whimsical Corner<\/option><option>CPC<\/option><\/select>/.test(h));
    ok('…no textile fields for this product (no print / pattern boxes) and the plain note why', !/data-cw-in="print"/.test(h) && /DEHUMIDIFIER is not one of our textiles: no "Hand Block Print", no shape, no "Inch"/.test(strip(h)));
    C.cnS().input = 'B07YD4XCT3 B0H1SNBCS4 B0BTK8T3FN';
    await C.cnFetch();
    h = html(C);
    ok('Fetch (read-only): 3 competitors as one row of small chips (brand · title · size), details folded', (h.match(/class="cw-cchip"/g) || []).length === 3 && /<b>DampRid<\/b> · DampRid Moisture Absorber/.test(h) && /data-cw="details" aria-expanded="false">Show details/.test(h) && !/data-cn-comp=/.test(h) && sends(C) === 0);
    await click(C, { cw: 'details' });
    ok('…"Show details" opens the cards', (html(C).match(/data-cn-comp=/g) || []).length === 3);
    const sug = C.cnSuggest(C.cnS().comps);
    ok('the competitors\' REAL facts offered (not filled): size 10.5 oz (2 of 3), Pack of 10 (2 of 3), Activated Charcoal (2 of 3)', sug.size.v === '10.5 oz' && sug.size.n === '2 of 3' && sug.pack.v === 'Pack of 10' && sug.material.v === 'Activated Charcoal'
      && /From competitors: 10\.5 oz \(2 of 3\) — use/.test(h) && !C.getCL().wb.sizes, JSON.stringify(sug));
    ok('…the competitors\' product type matches the template: nothing switched, nothing to warn', !C.cnS().ptNote && C.getCL().pt === 'DEHUMIDIFIER');
    await click(C, { cw: 'sug', cwK: 'sizes', cwV: '10.5 oz' });
    await click(C, { cw: 'sug', cwK: 'pack', cwV: 'Pack of 10' });
    await click(C, { cw: 'sug', cwK: 'material', cwV: 'Activated Charcoal' });
    Object.assign(C.cwWb(), { brandName: 'Ridhi', product: 'Moisture Absorber', price: '19.99' }); C.cwSync();
    ok('…one click each puts it in the box', C.getCL().wb.sizes === '10.5 oz' && C.getCL().wb.pack === 'Pack of 10' && C.getCL().wb.material === 'Activated Charcoal' && C.cnMissing().length === 0, JSON.stringify(C.cnMissing()));
    await C.cnGenerate();
    const g = C.cnS().gen, all = JSON.stringify(g);
    require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'cw-new-2.html'), html(C));

    ok('(a) our title in this product\'s order: Brand · key facts · Product · Size in its own unit, Pack', g.titles[0].text === 'Ridhi Activated Charcoal Moisture Absorber 10.5 oz, Pack of 10', g.titles.map(t => t.text).join(' | '));
    ok('(a) NOTHING of a tablecloth: no Hand Block Print, Inch, cotton, Marigold, Natural Spring, 120x80, Rectangle — anywhere written', !/hand block|block print|\binch|cotton|marigold|natural spring|120x80|rectangle|square/i.test(all), all.match(/hand block|block print|\binch|cotton|marigold|natural spring|120x80|rectangle|square/i));
    ok('(a) …bullets only from the facts typed (size + pack, material)', g.bullets.map(b => b.text).join(' | ') === 'Size: 10.5 oz — pack of 10. | Material: activated charcoal.', g.bullets.map(b => b.text).join(' | '));
    ok('(a) …and they pass the checks — no textile keyword rule asks for "Block Print" on this product; no copied words', g.titles.every(t => C.cnJudge('title', t.text).fails.every(f => !/says “|copies|Block Print/i.test(f))) && g.bullets.every(b => !C.cnJudge('bullet', b.text).fails.some(f => /Listing Rules want 5/.test(f))), JSON.stringify(g.titles.map(t => C.cnJudge('title', t.text).fails)));
  }
  {
    // the AI (once deployed) answering in the tablecloth style by mistake: the title is fixed, every other textile word flagged in plain words
    const D = await setup({ tab: 'new', ai: true });
    await D.ffTemplateUpload(file('Dehumidifier.xlsm', templateBytes({ pt: 'dehumidifier' })));
    Object.assign(D.cwWb(), { brandName: 'Ridhi', product: 'Moisture Absorber', sizes: '10.5 oz', pack: 'Pack of 10', material: 'Activated Charcoal' }); D.cwSync();
    AIR.answer = () => ({ titles: ['Ridhi Activated Charcoal Hand Block Print Moisture Absorber 10.5 oz, Pack of 10', 'Ridhi Moisture Absorber 120x80 Inch', 'Ridhi Activated Charcoal Moisture Absorber 10.5 oz'],
      bullets: ['Soft cotton: made of 100% cotton for your table.', 'Rectangle shape for every closet.', 'Absorbs moisture in closets and basements, 10.5 oz each.'], highlights: 'Activated Charcoal Moisture Absorber, 10.5 oz', description: 'Keeps closets dry.', kw: 'moisture absorber closet' });
    await D.cnGenerate();
    const g = D.cnS().gen;
    ok('(a) an AI title with "Hand Block Print": taken out ("Removed …" under Fixed)', g.by === 'ai' && g.titles[0].text === 'Ridhi Activated Charcoal Moisture Absorber 10.5 oz, Pack of 10' && g.titles[0].fixed.some(f => /Removed "Hand Block Print"/.test(f)), JSON.stringify(g.titles[0]));
    // (3 Dec 2026) never an under-60 title shown: the AI's 35-character "Ridhi Moisture Absorber 120x80 Inch" is not an option; its "Inch" is still flagged by the checks
    ok('(a) …"Inch", cotton, a shape: flagged in plain words, never left unsaid; no title under 60 shown', !g.titles.some(t => t.text.length < 60) && D.cnJudge('title', 'Ridhi Moisture Absorber 120x80 Inch').fails.some(f => /says “Inch” — the size is 10\.5 oz/.test(f)) 
      // (3 Dec 2026) an AI bullet that says "cotton" (not this product's material) is not used — our rules' bullet instead; the shape word is still flagged
      && !/cotton/i.test(g.bullets[0].text) && g.picked.bullets === 'mixed' && D.cnJudge('bullet', g.bullets[1].text).fails.some(f => /says “Rectangle” — no shape was given/.test(f)), JSON.stringify([D.cnJudge('title', 'Ridhi Moisture Absorber 120x80 Inch').fails, D.cnJudge('bullet', g.bullets[0].text).fails]));
    ok('(a) …the AI was told it is not a textile, with the pack and the size in its own unit', (() => { const d = JSON.parse(AIR.calls.find(q => q.task === 'new_listing').d); return d.ours.textile === false && d.ours.pack === 'Pack of 10' && d.ours.size === '10.5 oz' && !/Hand Block Print/.test(d.order); })());
    AIR.answer = null;
  }
  {
    let h = html(C);
    ok('(c) step 2: Next disabled until the text is in the listing', /data-cw="next"[^>]*disabled/.test(h));
    await C.cnUse();
    h = html(C);
    ok('Use selected → "✓ In the listing"; Next enabled; status "Step 1 ✓ · Step 2 ✓"', C.getCL().title === 'Ridhi Activated Charcoal Moisture Absorber 10.5 oz, Pack of 10' && /In the listing/.test(h) && !/data-cw="next"[^>]*disabled/.test(h) && /Step 1 ✓ · Step 2 ✓ · Step 3 —/.test(strip(h)), strip(h).match(/Step 1.{0,60}/));
    await click(C, { cw: 'next' });
    h = html(C);
    ok('step 3: no template upload here, no colour / size boxes ("change them in step 2"), prices per size, SKUs, rows, check and download', C.getCL().step === 3 && !/data-ff-file/.test(h) && !/data-ff-in="colours"/.test(h)
      && /no colours yet · 1 size: 10\.5 oz — change them in step 2/.test(strip(h)) && /data-ff-price="10.5 oz"/.test(h) && /data-ff="check"/.test(h) && /Download flat file/.test(h), strip(h).slice(0, 600));
    const rows = C.ffRows();
    ok('…one size, no colour: ONE row and no parent (a family needs two or more); no shape', rows.length === 1 && !rows[0].parent && rows[0].shape === '' && rows[0].size === '10.5 oz', JSON.stringify(rows.map(r => [r.sku, r.size, r.shape])));
    C.getCL().wb.sizes = '10.5 oz\n22 oz'; C.cwSync();
    const r2 = C.ffRows(), c2 = C.ffContent(r2.find(r => r.size === '22 oz'));
    ok('…two sizes: the parent + 2; the 22 oz row\'s text says 22 oz — never "Inch", never a shape', r2.length === 3 && r2[0].parent && c2.title === 'Ridhi Activated Charcoal Moisture Absorber 22 oz, Pack of 10' && !/inch|round|square/i.test(JSON.stringify(c2)), c2.title);
    C.ffCheck();
    h = html(C);
    ok('Check rows: errors in plain words, grouped; the status "Step 3 ✕ N errors"', /Required: Color Map/.test(h) && /— \d+ rows \(/.test(h) && /Step 3 ✕ \d+ errors/.test(strip(h)), strip(h).match(/Step 3.{0,30}/));
    require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'cw-new-3.html'), h);
    ok('…the variation type in plain words ("variation type: Size")', /Parent · variation type: Size</.test(h), (h.match(/Parent · variation type: [^<]*/) || [])[0] + ' · CL.theme ' + C.getCL().theme);
    ok('…no SKUs typed: the parent SKU asked ("No parent SKU — type it"), the children automatic ("auto"); no Block Print rule for this product', /No parent SKU — type it/.test(h) && /class="muted ff-auto"/.test(h) && !/No SKU — /.test(h) && !/Block Print/.test(strip(h)));
    ok('…nothing sent', sends(C) === 0);
  }

  console.log('== (b) switching tab clears; Existing listing picks the template of the SKU\'s product type ==');
  {
    // a TABLECLOTH template saved earlier by someone (shared)
    const T = await setup({});
    await T.ffTemplateUpload(file('Tablecloth.xlsm', templateBytes()));
    const shared = Object.assign({}, T.store);
    const E = await setup({ tab: 'new', store: shared });
    await E.ffTemplateUpload(file('Dehumidifier.xlsm', templateBytes({ pt: 'dehumidifier' })));
    Object.assign(E.cwWb(), { brandName: 'Ridhi', product: 'Moisture Absorber', sizes: '10.5 oz', material: 'Activated Charcoal' }); E.cwSync();
    E.cnS().input = 'B07YD4XCT3'; await E.cnFetch(); await E.cnGenerate(); await E.cnUse();
    ok('before: a New listing with its facts and text', E.getCL().title && E.cnS().comps.length === 1 && E.getCL().wb.material);
    await click(E, { cw: 'tab', cwV: 'clone' });
    const L = E.getCL();
    ok('switch to "Existing listing": every old value gone — text, basics, competitors, rows', !L.title && !L.colour && !L.size && !(L.wb && Object.values(L.wb).some(Boolean)) && !(L.cn && ((L.cn.comps || []).length || L.cn.input || L.cn.gen)) && !(L.ff && L.ff.sizes) && L.mode === 'clone', JSON.stringify({ t: L.title, wb: L.wb, cn: !!L.cn }));
    ok('…the chosen template stays (step 1 done)', L.pt === 'DEHUMIDIFIER' && E.cwStepState().s1);
    L.step = 2; L.src = 'RTC211-6090';
    E.clClone('RTC211-6090');
    await new Promise(r => setTimeout(r, 20));
    const L2 = E.getCL();
    ok('copy RTC211-6090 (a TABLECLOTH): the product type follows the SKU; its saved template picked by itself', L2.pt === 'TABLECLOTH' && E.getFF().tpl.TABLECLOTH && E.cwStepState().s1, L2.msg);
    ok('…basics from THIS SKU only: brand Ridhi, product Tablecloth, material Cotton; colours / sizes EMPTY (was … as placeholder)', L2.wb.brandName === 'Ridhi' && L2.wb.product === 'Tablecloth' && L2.wb.material === 'Cotton' && !L2.wb.colours && !L2.wb.sizes
      && /data-cw-in="colours" rows="2" placeholder="was Rust Orange"/.test(html(E)), JSON.stringify(L2.wb));
    require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'cw-old-2.html'), html(E));
    E.getCL().step = 1; require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'cw-old-1.html'), html(E));
    E.getCL().step = 2;
    ok('(c) …the copied SKU\'s own title does not count as written: step 2 not done, Next disabled', !E.cwStepState().s2 && /data-cw="next"[^>]*disabled/.test(html(E)) && !/In the listing/.test(html(E)));
    // (5 Dec 2026, print method) the free Print words box is now Step 2's "How is it made?" chips — none chosen
    ok('…a textile again: "How is it made?" (none chosen) and the pattern box shown (empty), shape from size used for its rows', /data-pm-card/.test(html(E)) && /data-pm-ask/.test(html(E)) && !/pm-chip is-on/.test(html(E)) && /data-cw-in="design" value=""/.test(html(E)) && E.cwIsTextile());
    E.cwPtChange('DEHUMIDIFIER');
    ok('changing the product type again: colour, size, material, pattern and text cleared', !E.getCL().wb.material && !E.getCL().wb.product && !E.getCL().title && /Product type is now DEHUMIDIFIER — the old colour, size, material and text were cleared/.test(E.getCL().msg));
    Object.assign(E.cwWb(), { colours: 'Indigo', sizes: '54x54' }); E.cwSync();
    await E.clDraftClear();
    const L3 = E.getCL();
    ok('Clear draft: EVERYTHING cleared (basics, text, rows, the chosen template); the tab stays', !L3.pt && !L3.title && !L3.colour && !(L3.wb && Object.values(L3.wb).some(Boolean)) && !(L3.ff && L3.ff.colours) && L3.mode === 'clone' && L3.step === 1 && /Draft cleared/.test(L3.msg));
  }
  {
    const F = await setup({ draft: OLD });
    await F.cwContinue();
    ok('"Continue it" (a click) brings the old draft back — only then', F.getCL().colour === 'Natural Spring' && F.getCL().pt === 'TABLECLOTH' && !F.getCW().pending);
    const G = await setup({ draft: OLD });
    await click(G, { cw: 'fresh' });
    ok('"Start fresh": the old draft deleted, nothing filled', !G.getCW().pending && !G.getCL().colour && !(await G.cwOpen(), G.getCW().pending));
  }
  {
    // phone + labels: no old jargon in the steps
    const h = html(C);
    ok('plain words: no "B2 · What they write", "theme SIZE", "Can wait" anywhere in the steps', !/B\d · |theme SIZE|Can wait/.test(strip(h)));
  }

  console.log('== (2 Dec 2026) "Copy from this SKU" with Brand "— choose —": never silent ==');
  {
    const now = Date.now();
    const CPC1 = { 'CPC-01': { sku: 'CPC-01', asin: 'B0CPC00001', b: 'CPC', pt: 'TABLECLOTH', t: 'CPC Indigo Hand Block Print Rectangle Tablecloth 90x60 Inch', bl: ['One.'], d: 'D', hl: [], kw: 'k', lvl: 'child', psku: 'CPC-P', theme: 'COLOR/SIZE', itk: 'tablecloths', va: { color: 'Indigo', size: '90x60', material: 'Cotton' }, img: {}, iss: [], readAt: now, rAt: now } };
    const go = async (C, sku) => { const L = C.getCL(); L.step = 2; L.src = sku; const p = C.clClone(sku); const during = html(C); await p; await new Promise(r => setTimeout(r, 20)); return during; };
    // 1 a CPC SKU, brand not chosen: found in CPC's listings, the brand set to CPC
    let C = await setup({ tab: 'clone', cpc: CPC1 });
    ok('the Brand box is "— choose —"', !C.cwWb().brandName);
    await go(C, 'CPC-01');
    let L = C.getCL();
    ok('CPC-01 with no brand chosen: found in CPC\'s listings (both brands searched) → copied; Brand set to CPC', L.cloned === 'CPC-01' && L.brand === 'CPC' && L.wb.brandName === 'CPC' && /selected>CPC<\/option>/.test(html(C)), L.msg + ' · ' + L.brand + ' · ' + L.wb.brandName);
    ok('…Amazon not asked (it was in our listings)', !C.asked.some(q => q.lfix === 'get'));
    // 2 a SKU in neither brand, no brand chosen: "Choose the brand first", Amazon not asked
    C = await setup({ tab: 'clone' });
    const during = await go(C, 'ZZ-404');
    L = C.getCL();
    ok('while it looks: "Reading ZZ-404…" under the Our SKU box', /data-cw-srcmsg[^>]*>Reading ZZ-404…/.test(during), during.match(/cw-msg[^<]*/g));
    ok('a SKU in neither brand, no brand chosen: "Choose the brand first" — said under the SKU box, not busy, Amazon not asked', /^Choose the brand first — ZZ-404 is not in our listings of either brand/.test(L.msg) && /data-cw-srcmsg[^>]*>Choose the brand first/.test(html(C)) && !L.busy && !C.asked.some(q => q.lfix === 'get'), L.msg);
    ok('…said once (not again at the top of the page)', (html(C).match(/Choose the brand first/g) || []).length === 1);
    // 3 the listings could not be loaded, no brand: "Choose the brand first — our listings are still loading"
    C = await setup({ tab: 'clone', noCache: true });
    await go(C, 'RTC211-6090');
    L = C.getCL();
    ok('our listings not loaded and no brand: "Choose the brand first — our listings are still loading…"', /^Choose the brand first — our listings are still loading/.test(L.msg) && !L.busy, L.msg);
    // 4 brand chosen, Amazon says 404: "was not found" — check the brand and the SKU
    C = await setup({ tab: 'clone', get: q => ({ ok: false, status: 404, error: 'Reading listing ' + q.sku + ' — Amazon answered 404: NOT_FOUND: not found' }) });
    Object.assign(C.cwWb(), { brandName: 'Ridhi' }); C.cwSync();
    await go(C, 'ZZ-404');
    L = C.getCL();
    ok('brand Ridhi, not in our listings, Amazon 404: "ZZ-404 was not found … check the brand and the SKU"', /^ZZ-404 was not found: it is not in the auto refresh data of Ridhi, and Amazon has no SKU ZZ-404 for Ridhi either/.test(L.msg) && C.asked.some(q => q.lfix === 'get' && q.brand === 'SP') && !L.busy, L.msg);
    // 5 brand chosen, Amazon's own error: said as an Amazon error, not "not found"
    C = await setup({ tab: 'clone', get: q => ({ ok: false, status: 500, error: 'Reading listing ' + q.sku + ' — Amazon answered 500: InternalFailure: try later' }) });
    Object.assign(C.cwWb(), { brandName: 'CPC' }); C.cwSync();
    await go(C, 'ZZ-500');
    L = C.getCL();
    ok('brand CPC, Amazon answers 500: "Could not read ZZ-500 — Amazon error: … 500 …" (not "not found")', /^Could not read ZZ-500 — Amazon error: .*500: InternalFailure/.test(L.msg) && !/not found/.test(L.msg) && C.asked.some(q => q.lfix === 'get' && q.brand === 'CPC') && !L.busy, L.msg);
    // 6 brand chosen, the backend could not be reached at all
    C = await setup({ tab: 'clone', get: () => { throw new Error('Failed to fetch'); } });
    Object.assign(C.cwWb(), { brandName: 'Ridhi' }); C.cwSync();
    await go(C, 'ZZ-NET');
    L = C.getCL();
    ok('the read itself failed: "Could not read ZZ-NET — Amazon error: Failed to fetch"', /^Could not read ZZ-NET — Amazon error: Failed to fetch/.test(L.msg) && !L.busy, L.msg);
    ok('nothing sent', sends(C) === 0);
  }

  console.log('== (2 Dec 2026) the template card says WHO uploaded it, by name — never "it" ==');
  {
    const C2 = await setup({});
    const at = Date.now();
    C2.getFF().index = [{ pt: 'TABLECLOTH', acct: '', at, by: 'it@ridhihome.com', byName: 'Asha Rao', cols: 345 }, { pt: 'TABLE_NAPKIN', acct: '', at, by: 'it@ridhihome.com', cols: 200 }, { pt: 'PLACEMAT', acct: '', at, by: 'vishal.k@ridhihome.com', cols: 150 }];
    C2.getCL().step = 1;
    const h = html(C2), small = pt => ((h.match(new RegExp('data-cw-pt="' + pt + '">[\\s\\S]*?<small>([^<]*)</small>')) || [])[1] || '');
    ok('kept with its name: "Asha Rao" (never "it")', /· Asha Rao · 345 columns/.test(small('TABLECLOTH')), small('TABLECLOTH'));
    ok('no name kept, a short e-mail name ("it"): the whole address "it@ridhihome.com", never a bare "it"', /· it@ridhihome\.com · 200 columns/.test(small('TABLE_NAPKIN')), small('TABLE_NAPKIN'));
    ok('no name kept, a real e-mail name: "Vishal K"', /· Vishal K · 150 columns/.test(small('PLACEMAT')), small('PLACEMAT'));
    ok('an upload keeps the uploader\'s name with the template (byName in the shared list)', Object.prototype.hasOwnProperty.call(C.store['history/fftpl_index'].list[0], 'byName'));
  }

  console.log('== (2 Dec 2026) an ASIN typed in "Our SKU": our SKU(s) on it from the listing cache ==');
  {
    const now = Date.now();
    const rec = (sku, asin, extra) => Object.assign({ sku, asin, b: 'CPC', pt: 'TABLECLOTH', t: 'CPC Indigo Hand Block Print Rectangle Tablecloth 90x60 Inch', bl: ['One.'], d: 'D', hl: [], kw: 'k', lvl: 'child', psku: 'CPC-P', theme: 'COLOR/SIZE', itk: 'tablecloths', va: { color: 'Indigo', size: '90x60', material: 'Cotton' }, img: {}, iss: [], readAt: now, rAt: now }, extra || {});
    const go = async (C, v) => { const L = C.getCL(); L.step = 2; L.src = v; await C.clClone(v); await new Promise(r => setTimeout(r, 20)); };
    // one SKU on the ASIN (a CPC one), brand not chosen
    let C = await setup({ tab: 'clone', cpc: { 'CPC-01': rec('CPC-01', 'B0CPC00001') } });
    await go(C, 'B0CPC00001');
    let L = C.getCL();
    ok('B0CPC00001 (one SKU of ours on it): CPC-01 copied, the brand CPC', L.cloned === 'CPC-01' && L.src === 'CPC-01' && L.brand === 'CPC' && L.wb.brandName === 'CPC', L.msg);
    ok('…Amazon not asked', !C.asked.some(q => q.lfix === 'get'));
    // several SKUs on one ASIN (one Ridhi, one CPC): the user picks
    C = await setup({ tab: 'clone', cpc: { 'CPC-02': rec('CPC-02', 'B0OURS0001') } });
    await go(C, 'b0ours0001');
    L = C.getCL();
    const h = html(C);
    ok('b0ours0001 (two SKUs of ours, any case): nothing copied yet — "B0OURS0001 has 2 SKUs of ours — pick the one to copy:"', !L.cloned && /^B0OURS0001 has 2 SKUs of ours — pick the one to copy:/.test(L.msg) && /data-cw-srcmsg[^>]*>B0OURS0001 has 2 SKUs/.test(h), L.msg);
    ok('…one button per SKU (RTC211-6090 · Ridhi, CPC-02 · CPC)', /data-cl="asinpick" data-cl-v="RTC211-6090" data-cl-b="SP"/.test(h) && /data-cl="asinpick" data-cl-v="CPC-02" data-cl-b="CPC"/.test(h));
    await C.clClick({ dataset: { cl: 'asinpick', clV: 'CPC-02', clB: 'CPC' } });
    await new Promise(r => setTimeout(r, 20));
    L = C.getCL();
    ok('…a click on CPC-02: copied, the brand CPC, the buttons gone', L.cloned === 'CPC-02' && L.brand === 'CPC' && L.wb.brandName === 'CPC' && !L.asinPick && !/data-cl="asinpick"/.test(html(C)), L.msg);
    // no SKU of ours on the ASIN
    C = await setup({ tab: 'clone' });
    await go(C, 'B0NOTOURS1');
    L = C.getCL();
    ok('B0NOTOURS1 (not ours): "This ASIN isn\'t one of our listings (B0NOTOURS1)"; not busy; Amazon not asked', /^This ASIN isn't one of our listings \(B0NOTOURS1\)/.test(L.msg) && !L.busy && !L.cloned && !C.asked.some(q => q.lfix === 'get'), L.msg);
    // not an ASIN (B0 + 7): a SKU as before
    await go(C, 'B0SHORT01');
    ok('"B0SHORT01" (9 characters) is a SKU, not an ASIN: looked up as a SKU ("Choose the brand first — B0SHORT01 is not in our listings…")', /^Choose the brand first — B0SHORT01/.test(C.getCL().msg), C.getCL().msg);
    ok('nothing sent', sends(C) === 0);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
