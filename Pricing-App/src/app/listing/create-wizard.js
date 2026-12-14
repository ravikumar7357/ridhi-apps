/* ================= LISTING · CREATE LISTING — THE 3-STEP WIZARD (redesign, 30 Nov 2026) =================
 * The Create Listing screen, re-arranged (every working part is the same code as before — the clone, Fetch, Generate, the SKU generator,
 * Check rows, the download; nothing is sent to Amazon):
 *   • the "Amazon data: … · next refresh ~…" line (listing-match.js lmAgeDraw — paneCreate is one of LM_PANES);
 *   • the SAME switch as Listing Optimiser's "Review one ASIN | Season planner" (.seg.sp-switch / .segbtn with a <small> line):
 *       Existing listing — New colour/size in our family (the clone) · New listing — Learn from competitors.
 *     The last tab is remembered per person (localStorage, in try/catch). Changing tab clears the old values (cwReset).
 *   • the stepper (the Season planner's .sp-steps / .sp-step, numbered circles with icons) — one step open at a time, Back / Next:
 *       1 Upload template — a drop zone; the saved templates as cards (flat-file.js FF.index, shared); the Existing tab picks the one of
 *         the SKU's product type by itself. Next only once a template is chosen.
 *       2 What to write — Existing: our SKU (copies product type, parent, attributes); New: up to 5 competitor ASINs → Fetch (collapsed
 *         chips, "show details"). Our basics (brand, product name, material, colour(s), size(s), pack / count, price) — EMPTY by default,
 *         placeholders only; never from an old draft. ✨ Generate / Prepare → pick the text → it goes into the listing.
 *       3 Rows & download — colours × sizes → the parent + children, SKUs, Check rows, Download .xlsx / .txt (flat-file.js).
 *   • the status line "Step 1 ✓ · Step 2 ✓ · Step 3 — 2 errors".
 *   • "Single SKU, no flat file" opens the old one-SKU form (create-listing.js clDraw with CL.view 'single').
 * AN OLD DRAFT is offered ("Continue where you left off"), never filled in by itself. Changing the product type clears colour, size, shape,
 * pattern, material and every written text (cwPtChange). Every name starts with cw / CW. */

const CW_TABS = [['clone', 'Existing listing', 'New colour/size in our family'], ['new', 'New listing', 'Learn from competitors']];
const CW_STEPS = [[1, 'pick', 'Upload template', "Amazon's file for the category"], [2, 'check', 'What to write', 'Our facts and the text'], [3, 'fix', 'Rows & download', 'Every colour × size, checked']];
// "How it works": three lines per step
const CW_HOW = {
  1: ["Download Amazon's flat-file template for the category from Seller Central (Catalog → Add Products via Upload), for the brand's own account.", 'Drop it here once: the whole team uses it for that product type and brand (TABLECLOTH · CPC, TABLECLOTH · Ridhi).', 'Sellora reads its columns, its required fields, its allowed values and its own rules from the file.'],
  2: ['Existing listing: copy one of our SKUs (new colour / size in its family). New listing: paste competitors to learn from. Or import "Need Listing" rows from the stock file.', 'Type only what is true for our product — brand, product, material, colours, sizes, price; for anything that is not a textile also batteries and Dangerous goods.', 'Prepare the text (our house style; ✨ AI when set up), pick and Use it.'],
  3: ['Every colour × size is a row; each says "Required x/x · Conditionally required y/y" and what is still missing (red "fill this").', 'Check rows (errors and warnings — the download always works: "Download anyway — N errors"), then Download the flat file — or Check with Amazon and Send as JSON.', 'What you type or choose is kept exactly as typed (a value not in Amazon\'s list too — an orange note); "Undo my edit" puts the automatic value back.', 'A row Amazon already has is a Partial update (only the filled columns change); Full update only on purpose.'],
};
const CW_BRANDS = [['Ridhi', 'SP'], ['Whimsical Corner', 'SP'], ['CPC', 'CPC']];
let CW = { pending: null, details: false };

const cwEsc = s => String(s == null ? '' : s).replace(/[<>&"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]));
const cwLines = s => String(s || '').split(/\n|;/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
const cwWb = () => { if (!CL.wb) CL.wb = cwWbBlank(); const b = cwWbBlank(); Object.keys(b).forEach(k => { if (CL.wb[k] == null) CL.wb[k] = b[k]; }); return CL.wb; };
// batt / dg: asked of a product that is not one of our textiles (ours: No / Not Applicable by default)
const cwWbBlank = () => ({ brandName: '', product: '', material: '', colours: '', sizes: '', pack: '', price: '', print: '', method: '', methodOther: '', design: '', batt: '', dg: '', setN: '', setDesigns: '', setMix: '', setColours: '', asTyped: {}, hand: {}, handWas: {} });
/* (14 Dec 2026) MY HAND EDITS ALWAYS WIN — step 2: a basic the person typed or chose (wb.hand[k]) is never replaced by an automatic value
 * (Copy-from keeps it — the brand still follows the copied SKU); wb.handWas[k]: the automatic value it replaced, put back by "Undo my edit". */
const CW_HAND = ['product', 'material', 'colours', 'sizes', 'pack', 'price', 'design'];
function cwHandMark(wb, k) {
  if (!CW_HAND.includes(k)) return;
  wb.hand = wb.hand || {}; wb.handWas = wb.handWas || {};
  if (!wb.hand[k]) { wb.hand[k] = true; wb.handWas[k] = String(wb[k] == null ? '' : wb[k]); }
}
const cwTplKey = () => 'sellora.cl.tab.' + String((typeof ME !== 'undefined' && ME && ME.email) || 'me').toLowerCase();
const cwStep = () => Math.min(3, Math.max(1, Number(CL.step) || 1));
const cwTpl = () => (typeof FF !== 'undefined' && CL.pt ? FF.tpl[String(CL.pt).toUpperCase()] : null) || null;

/* ----- the tab, and clearing old values ----- */
function cwTabLoad() {
  let t = '';
  try { t = typeof localStorage !== 'undefined' ? localStorage.getItem(cwTplKey()) || '' : ''; } catch (e) { t = ''; }
  return t === 'new' ? 'new' : 'clone';
}
/** Everything typed, copied, fetched and written goes; the brand, the tab and (keepTpl) the chosen template stay. */
function cwReset(o) {
  o = o || {};
  const keep = { brand: CL.brand, mode: o.mode || CL.mode, step: 1 };
  if (o.keepTpl && CL.pt && cwTpl()) Object.assign(keep, { pt: CL.pt, step: CL.step || 1 });
  CL = Object.assign(clBlank(), keep);
  if (o.keepTpl && keep.pt) CL.step = Math.min(cwStep(), 2);
  if (typeof FF !== 'undefined') { FF.sel = ''; FF.checked = null; FF.memo.k = ''; FF.cmemo.clear(); FF.msg = ''; }
  if (typeof CN_MEMO !== 'undefined') CN_MEMO.clear();
  CW.details = false;
}
function cwSetTab(tab) {
  tab = tab === 'new' ? 'new' : 'clone';
  if (tab === CL.mode) return false;
  cwReset({ mode: tab, keepTpl: true });
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(cwTplKey(), tab); } catch (e) { /* not remembered */ }
  CL.msg = '';
  if (typeof clDraftSoon === 'function') clDraftSoon();
  return true;
}
/** Another product type (another template, a SKU of another type, competitors of another type): colour, size, shape, pattern, material
 *  and every written text go — Natural Spring / 120x80 / Marigold / cotton never travel to another product. */
function cwPtChange(pt) {
  pt = String(pt || '').toUpperCase();
  if (pt === String(CL.pt || '').toUpperCase()) return false;
  const had = !!CL.pt;
  CL.pt = pt;
  if (!had) return true;
  const wb = cwWb();
  Object.assign(wb, { material: '', colours: '', sizes: '', pack: '', print: '', method: '', methodOther: '', design: '', product: '', batt: '', dg: '', setN: '', setDesigns: '', setMix: '', setColours: '', asTyped: {}, hand: {}, handWas: {} });
  Object.assign(CL, { colour: '', size: '', title: '', bullets: ['', '', '', '', ''], desc: '', kw: '', ai: {}, amz: null, schema: null, theme: '', kwNote: null });
  CL.fields = {};
  if (CL.cn) { CL.cn.gen = null; CL.cn.used = false; Object.assign(CL.cn.basics, { colour: '', size: '', material: '', design: '', print: '', product: '', pack: '' }); }
  if (CL.ff) Object.assign(CL.ff, { colours: '', sizes: '', price: {}, fills: {}, sizeWord: {}, over: {}, imp: null, impParent: {}, bkOn: false, blocks: [], bkOpen: 0, bkKept: {}, bkSeen: [], bkLabels: {}, bkShare: 0, bkNote: '' });
  if (typeof FF !== 'undefined') { FF.memo.k = ''; FF.cmemo.clear(); FF.checked = null; FF.sel = ''; }
  if (typeof CN_MEMO !== 'undefined') CN_MEMO.clear();
  CL.msg = `Product type is now ${pt} — the old colour, size, material and text were cleared.`;
  return true;
}
/** Our basics into every place that reads them (the form, Mode B's facts, the rows). */
function cwSync() {
  const wb = cwWb();
  if (typeof pmSyncWb === 'function') pmSyncWb(wb);            // (5 Dec 2026) the print words = how it is made (Step 2), never assumed
  const br = CW_BRANDS.find(b => b[0] === wb.brandName);
  if (br) { CL.brand = br[1]; CL.brandName = br[0]; } else CL.brandName = '';
  // (5 Dec 2026) the typing tidied with an undo (create-quality.js cqNorm): an assorted colour, Title Case, our size style, our product words
  const N = typeof cqNorm === 'function' ? cqNorm(wb) : { colours: cwLines(wb.colours), sizes: cwLines(wb.sizes), setBySize: {}, product: wb.product, pack: wb.pack };
  const cols = N.colours.map(x => x.split(/\s*=\s*/)[0]);
  const sizes = N.sizes.slice();                     // (2 Dec 2026) each size as typed (60x90 stays 60x90) — its set apart
  CL.colour = cols[0] ? (typeof lrCaps === 'function' ? lrCaps(cols[0]) : cols[0]) : '';
  // (14 Dec 2026) a line kept with its set ("Set of 2", "20x20 Set of 4"): the size without it, else the set itself
  CL.size = sizes[0] ? ((typeof cqSplitSize === 'function' ? cqSplitSize(sizes[0]).core : '') || sizes[0]) : '';
  CL.price = wb.price;
  if (typeof cnS === 'function') Object.assign(cnS().basics, { pt: CL.pt || '', product: N.product, material: wb.material, colour: cols[0] || '', size: sizes[0] || '', design: wb.design, print: wb.print, price: wb.price, pack: N.pack });
  // one SKU: the first colour and the first size only (the same steps; Sellora says so in step 2)
  if (CL.oneSku) { cols.length = Math.min(cols.length, 1); sizes.length = Math.min(sizes.length, 1); }
  if (typeof ffS === 'function') { const f = ffS(); f.colours = (CL.oneSku ? N.colours.slice(0, 1) : N.colours).join('\n'); f.sizes = sizes.join('\n'); f.setBySize = N.setBySize || {}; if (typeof FF !== 'undefined') FF.memo.k = ''; }
  // (11 Dec 2026, 2nd) Colour + size blocks: a colour typed at the top later gets its own block, one taken out leaves its block (colour-blocks.js)
  if (typeof bkSync === 'function') bkSync();
  // the brand chooses its template (TABLECLOTH · CPC or TABLECLOTH · Ridhi)
  if (CL.pt && typeof ffTplSync === 'function') ffTplSync(CL.pt);
}
const cwIsTextile = () => (typeof cnTextile === 'function' ? cnTextile(CL.pt, cwWb().print) : true);

/* ----- the steps ----- */
function cwStepState() {
  const tpl = cwTpl();
  const s1 = !!tpl;
  // the text is in only once it was USED (Use selected / Use it / Use all) — the copied SKU's own title is not the new listing's
  // …or the rows came from the stock file (their listings exist: a row with no title on Amazon and none written is an error in step 3)
  const s2 = s1 && ((!!String(CL.title || '').trim() && cwTextUsed()) || (typeof sfRows === 'function' && sfRows().length > 0));
  const chk = typeof FF !== 'undefined' && FF.checked && typeof ffCheckFresh === 'function' && ffCheckFresh() ? FF.checked : null;
  return { s1, s2, chk };
}
const cwTextUsed = () => (CL.mode === 'new' ? !!(CL.cn && CL.cn.used) : Object.values(CL.ai || {}).some(x => x && x.used));
const cwCanNext = st => (cwStep() === 1 ? st.s1 : cwStep() === 2 ? st.s2 : false);
/** Why Next is disabled, in plain words, each with the button that fixes it: [{ msg, btn: { label, attrs } }]. Empty when Next works.
 *  (Step 2 shows "✓ In the listing" as soon as the text is used — but Next also needs a template that serves the listing's brand.) */
function cwNextWhy(st) {
  const n = cwStep(), out = [], pt = String(CL.pt || '').toUpperCase();
  if (n > 2 || cwCanNext(st)) return out;
  const go1 = { label: '← Step 1', attrs: 'data-cw="go" data-cw-n="1"' };
  const miss = typeof FF !== 'undefined' && FF.miss && FF.miss.pt === pt ? FF.miss : null;
  if (!st.s1) {
    if (miss) out.push({ msg: `No ${pt} template for ${miss.brand} — upload ${miss.brand}'s in Step 1 (the saved one is ${miss.have.join(' / ')}'s)`, btn: n === 1 ? null : go1 });
    else if (typeof FF !== 'undefined' && pt && FF.loading[pt]) out.push({ msg: `Reading the saved ${pt} template…`, btn: null });
    else out.push({ msg: pt ? `No ${pt} template yet — upload Amazon's ${pt} template in Step 1` : "Upload Amazon's template for the category in Step 1 (or pick a saved one)", btn: n === 1 ? null : go1 });
  }
  if (n === 2) {
    const imp = typeof sfRows === 'function' ? sfRows() : [];
    const wb = cwWb(), focus = (k, label) => ({ label, attrs: `data-cw="focus" data-cw-f="${k}"` });
    if (!imp.length) {
      if (!wb.brandName) out.push({ msg: 'Choose the brand', btn: focus('brandName', 'Brand') });
      if (CL.mode === 'clone' && !CL.cloned) out.push({ msg: 'Copy one of our SKUs (the listing to start from)', btn: { label: 'Our SKU', attrs: 'data-cw="focus" data-cw-f="src"' } });
      if (!cwLines(wb.sizes).length && (cwIsTextile() || !cwLines(wb.colours).length)) out.push({ msg: 'Add at least one size', btn: focus('sizes', 'Sizes') });
      if (!cwLines(wb.colours).length && cwIsTextile()) out.push({ msg: 'Add at least one colour', btn: focus('colours', 'Colours') });
      else if (cwLines(wb.sizes).length && cwBkNeed()) out.push({ msg: cwBkNeed(), btn: null });
      if (!(String(CL.title || '').trim() && cwTextUsed())) {
        const gen = CL.mode === 'new' ? !!(CL.cn && CL.cn.gen) : Object.values(CL.ai || {}).some(x => x && !x.err);
        out.push(gen ? { msg: 'Pick a title and put the text in the listing', btn: CL.mode === 'new' ? { label: 'Use selected', attrs: 'data-cn="use"' } : { label: 'Use all', attrs: 'data-cl="aiuseall"' } }
          : { msg: 'Pick a title — prepare the text first', btn: CL.mode === 'new' ? { label: 'Prepare the text', attrs: 'data-cn="gen"' } : { label: 'Prepare the text', attrs: 'data-cl="prep"' } });
      }
    }
  }
  return out;
}
const cwWhyHtml = why => (why.length ? `<div class="cw-need cw-why" data-cw-why><b>Next needs:</b><ul>${why.map(w => `<li>${cwEsc(w.msg)}${w.btn ? ` <button type="button" class="ghost im-b" ${w.btn.attrs}>${cwEsc(w.btn.label)}</button>` : ''}</li>`).join('')}</ul></div>` : '');
// "Step 1 ✓ · Step 2 — · Step 3 —": ✓ done, — not yet; step 3 says its errors once checked ("Step 3 ✕ 2 errors") or ✓ when ready to download.
function cwStatusHtml(st) {
  const ok = '<span class="ff-ok">✓</span>';
  const s3 = st.chk ? (st.chk.errs.length ? `<b class="err">✕ ${st.chk.errs.length} error${st.chk.errs.length === 1 ? '' : 's'}</b>` : ok) : '—';
  return `<div class="cw-status" data-cw-status>Step 1 ${st.s1 ? ok : '—'} · Step 2 ${st.s2 ? ok : '—'} · Step 3 ${s3}</div>`;
}
function cwStepperHtml(st) {
  const icon = k => (typeof SP_ICON !== 'undefined' && SP_ICON[k]) || '';
  const done = n => (n === 1 ? st.s1 : n === 2 ? st.s2 : !!(st.chk && !st.chk.errs.length));
  const can = n => n === 1 || (n === 2 && st.s1) || (n === 3 && st.s2);
  return `<div class="sp-how cw-how"><div class="sp-steps cw-steps" role="tablist" aria-label="Steps">${CW_STEPS.map(([n, ic, t, s]) => `<button type="button" class="sp-step cw-step${cwStep() === n ? ' is-on' : ''}${done(n) ? ' is-done' : ''}" data-cw="go" data-cw-n="${n}" role="tab" aria-selected="${cwStep() === n}"${can(n) ? '' : ' disabled'}>`
    + `<span class="sp-step-n">${done(n) && cwStep() !== n ? '✓' : n}</span><span class="sp-step-i">${icon(ic)}</span><span><b>${cwEsc(t)}</b><small>${cwEsc(s)}</small></span></button>`).join('')}</div></div>`;
}

/* ----- step 1: the template ----- */
function cwStep1Html() {
  const tpl = cwTpl();
  const idx = typeof FF !== 'undefined' ? (FF.index || []) : [];
  const date = ms => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const name = pt => (typeof cnProductOf === 'function' ? cnProductOf(pt) : pt);
  // (2 Dec 2026) who uploaded it, by name: the name kept with it, else the names list, else the e-mail's name — a short one ("it") as the whole address
  const who = x => {
    if (x.byName) return x.byName;
    const e = String(x.by || '').toLowerCase();
    if (!e) return 'someone';
    let u = null;
    try { u = typeof tkUserOf === 'function' ? tkUserOf(e) : null; } catch (err) { u = null; }
    if (u && u.name) return u.name;
    const local = e.split('@')[0];
    return local.replace(/[^a-z]/g, '').length >= 3 ? (typeof sqName === 'function' ? sqName(e) : local) : e;
  };
  const cards = idx.length ? `<div class="cw-sub">Saved templates — click one to use it</div><div class="cw-tpls">${idx.map(x => `<button type="button" class="cw-tpl${String(CL.pt).toUpperCase() === x.pt && tpl ? ' is-on' : ''}" data-cw="tpl" data-cw-pt="${cwEsc(x.pt)}">`
    + `<b>${cwEsc(name(x.pt))}${x.acct && typeof ffAcctWord === 'function' ? ' · ' + cwEsc(ffAcctWord(x.acct)) : ''}</b><span class="ui-mono">${cwEsc(x.pt)}</span><small>${date(x.at)} · ${cwEsc(who(x))}${x.cols ? ` · ${x.cols} columns` : ''}</small></button>`).join('')}</div>` : '';
  const pend = typeof FF !== 'undefined' && FF.pendingTpl ? `<div class="cw-need">This template does not say its product type. Type it: <input data-cw-in="tplpt" placeholder="e.g. DEHUMIDIFIER" style="width:180px"> <button type="button" class="sp-main" data-cw="tplpt" style="width:auto;padding:4px 12px">Save template</button></div>` : '';
  const found = tpl ? `<div class="cw-found"><b>✓ ${cwEsc(name(CL.pt))}</b> <span class="ui-mono">${cwEsc(CL.pt)}</span> — ${tpl.cols.length} columns, <b>${tpl.nReq}</b> required, <b>${tpl.nValid}</b> lists of allowed values${tpl.ptFrom ? ` · product type from ${cwEsc(tpl.ptFrom)}` : ''}${tpl.meta && tpl.meta.at ? ` · template from ${date(tpl.meta.at)}` : ''}${tpl.settings ? ` · our rows start at row ${tpl.dataStart}` : ''}</div>` : '';
  const loading = typeof FF !== 'undefined' && CL.pt && FF.loading[String(CL.pt).toUpperCase()] ? '<div class="muted"><span class="spin"></span> Reading the saved template…</div>' : '';
  const miss = typeof FF !== 'undefined' && FF.miss && FF.miss.pt === String(CL.pt || '').toUpperCase() ? FF.miss : null;
  const missHtml = miss ? `<div class="cw-need" data-cw-miss>Download <b>${cwEsc(miss.pt)}</b> from <b>${cwEsc(miss.brand)}</b>'s Seller Central (Catalog → Add Products via Upload) and upload it here — the saved one is ${cwEsc(miss.have.join(' / '))}'s, and Amazon takes a brand only from its own account's template.</div>` : '';
  // (9 Dec 2026) New listing: the competitors first — Fetch reads them, and the product type most of them use picks the saved template
  const comp = CL.mode === 'new' ? cwCompHtml({ compact: true }) : '';
  return comp + missHtml + `<label class="cw-drop" data-cw-drop><input type="file" accept=".xlsm,.xlsx" data-ff-file="1" hidden><span class="cw-drop-i" aria-hidden="true">⬆</span>`
    + `<b>${tpl ? 'Upload another template' : "Upload Amazon's flat-file template for this category"}</b><small>.xlsx or .xlsm from Seller Central → Catalog → Add Products via Upload — drop it here or click</small></label>`
    + pend + found + loading + (tpl && typeof cpfViewHtml === 'function' ? cpfViewHtml() : '') + cards
    + (CL.mode === 'clone' ? '<div class="cw-help muted">Existing listing: once you pick the SKU in step 2, the saved template of its product type is chosen by itself.</div>' : '');
}

/* ----- step 2: what to write ----- */
// (3 Dec 2026) a size typed as a plain number is a round one's diameter: said beside the box — "90 → 90 Round"
function cwRoundHint(sizes) {
  const plain = cwLines(sizes).filter(l => /^\d+(?:\.\d+)?$/.test(l.trim()));
  return plain.length ? `<span class="muted cw-round" data-cw-round style="font-size:12px">${plain.map(l => `${cwEsc(l.trim())} → ${cwEsc(l.trim())} Round`).join(' · ')}</span>` : '';
}
function cwBasicsHtml() {
  const wb = cwWb(), textile = cwIsTextile();
  const sug = CL.mode === 'new' && typeof cnSuggest === 'function' ? cnSuggest((CL.cn && CL.cn.comps) || []) : {};
  const fill = '<span class="cw-fill">fill this</span>';
  const was = k => (CL.mode === 'clone' && CL.src ? ({ colours: CL.srcColour, sizes: CL.srcSize }[k] || '') : '');
  // (9 Dec 2026) the material most of the competitors agree on, put in the empty box after Fetch — marked until it is changed
  const tk = CL.mode === 'new' && CL.cn && CL.cn.took && CL.cn.took.material;
  const took = tk && String(wb.material || '').trim() === tk.v ? tk : null;
  const use = (k, v, n) => (v ? `<button type="button" class="cw-sug" data-cw="sug" data-cw-k="${k}" data-cw-v="${cwEsc(v)}" title="Most of the competitors">From competitors: ${cwEsc(v)}${n ? ` (${n})` : ''} — use</button>` : '');
  const box = (k, label, ph, o) => {
    o = o || {};
    const v = wb[k];
    const input = o.area ? `<textarea data-cw-in="${k}" rows="2" placeholder="${cwEsc(was(k) ? 'was ' + was(k) : ph)}">${cwEsc(v)}</textarea>` : `<input data-cw-in="${k}" value="${cwEsc(v)}" placeholder="${cwEsc(ph)}">`;
    // (14 Dec 2026) typed over an automatic value (Copy-from's, the competitors'): "Undo my edit" puts it back
    const hw = wb.hand && wb.hand[k] && wb.handWas ? String(wb.handWas[k] || '') : '';
    const undo = hw.trim() && hw !== String(v == null ? '' : v) ? `<button type="button" class="ghost im-b ff-undo" tabindex="-1" data-cw="undohand" data-cw-k="${k}" title="${cwEsc('Back to “' + hw.replace(/\s*\n\s*/g, ', ') + '”')}">Undo my edit</button>` : '';
    return `<label class="cw-f${o.wide ? ' is-wide' : ''}"><span>${label}${o.opt ? ' <small class="muted">optional</small>' : ''}</span>${input}${!String(v || '').trim() && o.need ? fill : ''}${o.sug || ''}${undo}</label>`;
  };
  const brand = `<label class="cw-f"><span>Brand</span><select data-cw-in="brandName"><option value="">— choose —</option>${CW_BRANDS.map(b => `<option${wb.brandName === b[0] ? ' selected' : ''}>${b[0]}</option>`).join('')}</select>${wb.brandName ? '' : '<span class="cw-fill">fill this</span>'}</label>`;
  return `<div class="cw-card"><div class="cw-h">Our basics <small class="muted">only what is true for OUR product — empty until you type it</small></div><div class="cw-basics">${brand}`
    + box('product', 'Product name', textile ? 'e.g. Tablecloth' : 'e.g. Moisture Absorber', { need: true })
    + box('material', 'Material', textile ? 'e.g. 100% Cotton' : 'e.g. Activated Charcoal', { need: !textile, sug: took ? `<span class="cn-took" data-cn-took>${took.picked ? 'picked from competitors' : `from competitors (${took.n} of ${took.of})`} — check it</span>` : use('material', sug.material && sug.material.v, sug.material && sug.material.n) })
    + box('colours', 'Colour(s)', 'one per line (add "= 305" for its own SKU code)', { area: true, need: textile, opt: !textile, sug: cwCodeMiss() })
    + box('sizes', 'Size(s)', textile ? 'one per line, e.g. 120x80' : 'one per line, e.g. 10.5 oz', { area: true, need: true, sug: use('sizes', sug.size && sug.size.v, sug.size && sug.size.n) + (textile ? cwRoundHint(wb.sizes) : '') + (typeof ffSwHtml === 'function' ? ffSwHtml() : '') })
    + box('pack', 'Pack / count', 'e.g. Pack of 10', { opt: true, sug: use('pack', sug.pack && sug.pack.v, sug.pack && sug.pack.n) })
    + box('price', 'Price (US $)', '0.00')
    + (textile ? box('design', 'Pattern / design name', 'e.g. Marigold', { opt: true })
      : cwPick('batt', 'Batteries?', [['No', 'No batteries'], ['Yes', 'Yes — needs, or comes with, batteries']], 'Yes asks the battery details in step 3')
        + cwPick('dg', 'Dangerous goods?', [['Not Applicable', 'No — not dangerous goods'], ['GHS', 'Yes — GHS (chemical labels)'], ['Transportation', 'Yes — transport rules'], ['Storage', 'Yes — storage rules'], ['Waste', 'Yes — waste rules'], ['Other', 'Yes — other'], ['Unknown', 'Not sure']], 'Yes asks the safety details in step 3'))
    + `</div>${typeof pmStep2Html === 'function' ? pmStep2Html() : ''}${typeof cqStep2Html === 'function' ? cqStep2Html() : ''}${textile ? '' : `<div class="cw-help muted">${cwEsc(CL.pt || 'This product')} is not one of our textiles: no "Hand Block Print", no shape, no "Inch" — sizes stay in their own unit (oz, ml, lb).</div>`}</div>`;
}
// A question with set answers (step 2: batteries, Dangerous goods), "fill this" until answered
function cwPick(k, label, opts, help) {
  const v = cwWb()[k];
  return `<label class="cw-f"><span>${label}</span><select data-cw-in="${k}"><option value="">— choose —</option>${opts.map(([val, t]) => `<option value="${cwEsc(val)}"${v === val ? ' selected' : ''}>${cwEsc(t)}</option>`).join('')}</select>${v ? '' : '<span class="cw-fill">fill this</span>'}<small class="muted">${cwEsc(help)}</small></label>`;
}
/** The competitors' card. o.compact (Step 1): the box, Fetch, each ASIN's read and the product type most of them use; Step 2: + what they
 *  say, the side-by-side comparison and the attributes' votes (create-new.js). */
function cwCompHtml(o) {
  o = o || {};
  const s = typeof cnS === 'function' ? cnS() : null;
  if (!s) return '';
  const p = typeof cnParse === 'function' ? cnParse(s.input) : { asins: [], bad: [] };
  const busy = CL.busy === 'cnfetch';
  const chips = (s.comps || []).map(c => `<span class="cw-cchip" title="${cwEsc(c.title)}"><b>${cwEsc(c.brand || c.asin)}</b> · ${cwEsc(c.title.slice(0, 48))}${c.title.length > 48 ? '…' : ''}${c.attrs.size ? ' · ' + cwEsc(c.attrs.size) : ''}</span>`).join('');
  const common = typeof cnCommon === 'function' ? cnCommon(s.comps) : [];
  // (9 Dec 2026) the product type most of them use, against the template chosen — one click to switch
  const pv = typeof cnPtVote === 'function' ? cnPtVote(s.comps || []) : { pt: '' };
  const ptLine = !pv.pt ? '' : CL.pt && String(CL.pt).toUpperCase() !== pv.pt
    ? `<div class="cw-warn" data-cw-ptnote>Most of these competitors are <b>${cwEsc(pv.pt)}</b> (${pv.n} of ${pv.of}); your template is ${cwEsc(CL.pt)}. <button type="button" class="ghost im-b" data-cw="tpl" data-cw-pt="${cwEsc(pv.pt)}">Use ${cwEsc(pv.pt)}</button></div>`
    : `<div class="cw-help muted" data-cw-ptnote>Product type: <b>${cwEsc(pv.pt)}</b> — ${pv.n} of ${pv.of} of them${CL.pt ? '' : ' (choose its template below)'}</div>`;
  const list = typeof cnFetchListHtml === 'function' ? cnFetchListHtml() : '';
  const head = `<div class="cw-card${o.compact ? ' cw-comp1' : ''}" data-cw-comp><div class="cw-h">Competitors <small class="muted">paste up to 5 ASINs or Amazon links — Fetch only reads them (amazon.com)</small></div>`
    + `<div class="cw-row"><textarea data-cn-in="input" rows="2" placeholder="B07YD4XCT3, https://www.amazon.com/dp/B0BTK8T3FN">${cwEsc(s.input)}</textarea>`
    + `<button type="button" class="${p.asins.length ? 'sp-main' : 'ghost im-b'}" data-cn="fetch" style="width:auto;padding:5px 14px"${p.asins.length && !busy ? '' : ' disabled'}>${busy ? 'Reading…' : `Fetch ${p.asins.length || ''}`.trim()}</button></div>`
    + (p.over ? `<div class="err" style="font-size:12px" data-cw-over>${p.over} more than the 5 allowed — only the first 5 are read</div>` : '')
    + (p.bad.length && !list ? `<div class="err" style="font-size:12px">Not an ASIN or Amazon link: ${cwEsc(p.bad.slice(0, 4).join(', '))}</div>` : '')
    + list + ptLine;
  if (o.compact) return head + (s.comps && s.comps.length ? `<div class="cw-help muted">${s.comps.length} read — what they say, the comparison and their attributes are in Step 2.</div>` : '') + '</div>';
  return head
    + (s.comps && s.comps.length ? `<div class="cw-sub">What competitors say</div><div class="cw-cchips">${chips}<button type="button" class="ghost im-b" data-cw="details" aria-expanded="${CW.details}">${CW.details ? 'Hide details' : 'Show details'}</button></div>`
      + (CW.details ? `<div class="cn-comps">${s.comps.map(cnCompHtml).join('')}</div>` : '')
      + (common.length ? `<div class="cw-sub">Words most of them use</div><div class="cn-row">${common.slice(0, 16).map(x => `<span class="cn-chip">${cwEsc(x.w)}</span>`).join('')}</div>` : '')
      + (typeof cnTruthHtml === 'function' ? cnTruthHtml() : '')                         // (9 Dec 2026, 2nd) What's true for OUR product?
      + (typeof cnSideHtml === 'function' ? cnSideHtml() : '') + (typeof cnVotesHtml === 'function' ? cnVotesHtml() : '')
      + (s.via === 'cat' ? '<div class="cw-help muted">Sales rank, price and the number of pictures come after the backend update.</div>' : '') : '') + '</div>';
}
function cwSkuHtml() {
  const v = CL.src || '';
  return `<div class="cw-card"><div class="cw-h">Our SKU <small class="muted">the listing to copy — its product type, parent and attributes</small></div>`
    + `<div class="cw-row"><input data-cl-in="src" value="${cwEsc(v)}" placeholder="e.g. RTC211-6090" style="max-width:240px"><button type="button" class="${v ? 'sp-main' : 'ghost im-b'}" data-cl="clone" style="width:auto;padding:5px 14px"${CL.busy === 'load' ? ' disabled' : ''}>${CL.busy === 'load' ? 'Copying…' : 'Copy from this SKU'}</button>`
    + (v ? `<button type="button" class="ghost im-b" data-cl="readall"${CL.busy ? ' disabled' : ''}>${CL.busy === 'read' ? 'Reading…' : 'Read every attribute from Amazon'}</button>` : '') + '</div>'
    + (typeof fpBoxHtml === 'function' ? fpBoxHtml() : '')                              // (11 Dec 2026, 3rd) the Parent SKU box (family-parent.js)
    + (CL.srcMsg ? `<div class="cw-msg" data-cw-srcmsg role="status">${cwEsc(CL.srcMsg)}</div>` : '')
    + (CL.asinPick && CL.asinPick.hits ? `<div class="cw-row" data-cw-asinpick>${CL.asinPick.hits.map(h => `<button type="button" class="ghost im-b" data-cl="asinpick" data-cl-v="${cwEsc(h.sku)}" data-cl-b="${cwEsc(h.brand)}" title="${cwEsc(h.t)}">${cwEsc(h.sku)} <small class="muted">${h.brand === 'CPC' ? 'CPC' : 'Ridhi'}${h.qty ? ` · ${h.qty} in stock` : ''}</small></button>`).join('')}</div>` : '')
    + (CL.cloned ? `<div class="cw-found">✓ Copied ${cwEsc(CL.cloned)} — product type <b>${cwEsc(CL.pt || '—')}</b>${CL.parentSku ? ` · parent ${cwEsc(CL.parentSku)}` : ''}${CL.theme ? ` · variation type: ${cwEsc(cwTheme(CL.theme))}` : ''}</div>` : '') + '</div>';
}
// (2 Dec 2026) the SKUs are made from each colour's code ("Amber Gold = 305"): a colour without one is said in red here
function cwCodeMiss() {
  const miss = cwLines(cwWb().colours).filter(l => !/=\s*\S/.test(l)).map(l => l.split('=')[0].trim()).filter(Boolean);
  if (!miss.length) return '';
  return `<span class="err" data-cw-codemiss style="font-size:12px">add the colour code (e.g. ${cwEsc(miss[0])} = 305)${miss.length > 1 ? ` — ${miss.length} colours have none: ${cwEsc(miss.slice(0, 4).join(', '))}${miss.length > 4 ? ' …' : ''}` : ''} — the SKU is made from it</span>`;
}
const cwTheme = t => { const k = String(t || '').toLowerCase().replace(/[^a-z]/g, ''); return /size/.test(k) && /colo/.test(k) ? 'Size & colour' : /colo/.test(k) ? 'Colour' : /size/.test(k) ? 'Size' : t; };
function cwWriteHtml() {
  if (CL.mode === 'new') {
    const s = cnS(), b = s.basics, ai = typeof aiOn === 'function' && aiOn();
    const ready = CL.pt && b.product && (b.size || !cwIsTextile());
    const gen = CL.busy === 'cngen';
    const miss = typeof cnMissing === 'function' ? cnMissing() : [];
    // (9 Dec 2026) ✨ Mix (its cost before the click, or why it cannot run) and Prepare from our rules; every option editable before Use selected
    const btns = typeof cnMixBtnsHtml === 'function' ? cnMixBtnsHtml(ready, 'Product name and size first')
      : `<button type="button" class="${ready ? 'sp-main' : 'ghost im-b'} ai-btn" data-cn="gen" style="width:auto;padding:5px 14px"${ready && !gen ? '' : ' disabled'}${ready ? '' : ' title="Product name and size first"'}>${gen ? (ai ? '✨ Writing…' : 'Preparing…') : s.gen ? (ai ? '✨ Generate again' : 'Prepare again') : (ai ? '✨ Generate' : 'Prepare the text')}</button>`;
    const n = (s.comps || []).length;
    return `<div class="cw-card"><div class="cw-h">The text <small class="muted">${ai ? `✨ the AI writes it in our style${n ? `, mixing the best points of ${n} competitor${n === 1 ? '' : 's'}` : ''}` : 'prepared by our rules from your facts'} — every option checked and editable; no sentence or brand name of a competitor's</small></div>`
      + (miss.length ? `<div class="cw-gap">Still to fill: ${miss.map(m => `<span class="cw-fill">${cwEsc(m)}</span>`).join(' ')}</div>` : '')
      + btns + (typeof rxCostNote === 'function' ? rxCostNote() : '')        // (11 Dec 2026, 2nd) the rows' own text: by our rules, no AI cost per row
      + (typeof cnGenHtml === 'function' ? cnGenHtml() : '') + (s.used && CL.title ? '<div class="cw-found">✓ In the listing — Next for the rows</div>' : '') + '</div>';
  }
  // Existing: the clone's own text with the new colour / size, by our rules (and the AI when set up)
  const fields = [['title', 'Title'], ['bullets', 'Bullet points'], ['hl', 'Item Highlights'], ['desc', 'Description'], ['kw', 'Search terms']];
  const has = Object.values(CL.ai || {}).some(x => x && !x.err);
  return `<div class="cw-card"><div class="cw-h">The text <small class="muted">from ${cwEsc(CL.src || 'the SKU')}, with the new colour and size — checked by our rules</small></div>`
    + `<button type="button" class="${CL.cloned && CL.colour && CL.size ? 'sp-main' : 'ghost im-b'} ai-btn" data-cl="prep" style="width:auto;padding:5px 14px"${CL.cloned && CL.colour && CL.size && !CL.busy ? '' : ' disabled'}${CL.cloned ? '' : ' title="Copy a SKU first"'}>${CL.busy === 'prep' ? '✨ Preparing…' : has ? 'Prepare again' : '✨ Prepare the text'}</button>`
    + (has ? ` <button type="button" class="sp-main" data-cl="aiuseall" style="width:auto;padding:5px 14px">Use all</button>` : '')
    + (typeof rxCostNote === 'function' ? rxCostNote() : '')
    + fields.map(([f, t]) => (CL.ai && CL.ai[f] ? `<div class="cw-sub">${t}</div>${clAiHtml(f)}` : '')).join('')
    + (CL.title && cwTextUsed() ? `<div class="cw-found">✓ In the listing — title: ${cwEsc(CL.title)}. Next for the rows</div>` : '') + '</div>';
}

/* ----- step 3: rows & download (flat-file.js) — never an empty panel ----- */
/** What step 3 still needs, in plain words, each with the step that gives it: [{ msg, n }]. */
function cwStep3Need() {
  const out = [];
  if (!CL.pt || !cwTpl()) {
    const loading = typeof FF !== 'undefined' && CL.pt && FF.loading[String(CL.pt).toUpperCase()];
    const miss = typeof FF !== 'undefined' && FF.miss && FF.miss.pt === String(CL.pt || '').toUpperCase() ? FF.miss : null;
    if (miss) out.push({ msg: `Download ${miss.pt} from ${miss.brand}'s Seller Central and upload it here — the saved ${miss.pt} template is ${miss.have.join(' / ')}'s`, n: 1 });
    else if (!loading) out.push({ msg: CL.pt ? `Choose Amazon's ${CL.pt} template in Step 1` : "Choose Amazon's template in Step 1", n: 1 });
  }
  const imp = typeof sfRows === 'function' ? sfRows() : [];
  if (!imp.length) {
    const s = typeof ffS === 'function' ? ffS() : { colours: '', sizes: '' };
    const nc = typeof ffColours === 'function' ? ffColours(s.colours).length : 0, nz = String(s.sizes || '').trim() ? 1 : 0;
    if (!nz && (cwIsTextile() || !nc)) out.push({ msg: 'Add at least one size in Step 2', n: 2 });
    if (!nc && cwIsTextile()) out.push({ msg: 'Add at least one colour in Step 2', n: 2 });
    const rowsMsg = cwBkNeed();
    if (!out.length && rowsMsg) out.push({ msg: rowsMsg + ' in Step 2', n: 2 });
  }
  if (!String(CL.title || '').trim() && !imp.length) out.push({ msg: 'Put the text in the listing in Step 2 (Prepare, then Use)', n: 2 });
  return out;
}
/** (11 Dec 2026) Colours and sizes are typed but they make no row: no block picks a colour and a size, or the family already has every
 *  pair (Existing listing) → the words, else ''. */
function cwBkNeed() {
  if (typeof ffRows !== 'function' || typeof bkOn !== 'function') return '';
  const kids = ffRows().filter(r => !r.parent);
  if (kids.length) return '';
  if (bkOn()) return 'Pick a colour and a size in a block (Colour + size)';
  return (typeof bkSkipped === 'function' ? bkSkipped() : []).length ? 'Every colour + size typed is already in the family — type a new colour or size' : '';
}
function cwStep3Html() {
  const need = cwStep3Need();
  const needHtml = need.length ? `<div class="cw-need cw-need3" data-cw-need>${need.map(x => `<div><b>${cwEsc(x.msg)}</b> <button type="button" class="ghost im-b" data-cw="go" data-cw-n="${x.n}">← Step ${x.n}</button></div>`).join('')}</div>` : '';
  if (typeof FF !== 'undefined' && CL.pt && FF.loading[String(CL.pt).toUpperCase()]) return needHtml + '<div class="muted"><span class="spin"></span> Reading the saved template…</div>';
  // nothing to make rows from: only what is missing (never the empty table, prices and buttons)
  if (need.some(x => x.n === 1 || /size|colour/.test(x.msg))) return needHtml;
  let body = '';
  try { body = typeof ffHtml === 'function' ? ffHtml({ wizard: true }) : ''; } catch (e) {
    // shown and logged as it is — the rows could not be drawn; the person can go back and change what step 2 holds
    console.error('Create Listing step 3 could not be drawn', e);
    return needHtml + `<div class="cw-need err" data-cw-err><b>Step 3 could not be drawn:</b> ${cwEsc((e && e.message) || e)} <button type="button" class="ghost im-b" data-cw="go" data-cw-n="2">← Step 2</button></div>`;
  }
  return needHtml + (body || `<div class="cw-need" data-cw-need><b>No rows yet — check the colours and sizes in Step 2</b> <button type="button" class="ghost im-b" data-cw="go" data-cw-n="2">← Step 2</button></div>`);
}

/* ----- the screen ----- */
function cwDraw() {
  if (typeof tgDraw === 'function' && !tgDraw.in) return tgDraw(cwDraw);         // (12 Dec 2026) type-guard.js
  const box = typeof $ === 'function' ? $('clPane') : null;
  if (!box) return;
  if (typeof cnS === 'function') cnS();
  const st = cwStepState();
  const n = cwStep();
  const pend = CW.pending ? `<div class="card cw-pend"><b>You have a draft</b> <span class="muted">${cwEsc(cwPendText(CW.pending))}</span><span class="cw-pend-a"><button type="button" class="sp-main" data-cw="continue" style="width:auto;padding:4px 12px">Continue it</button><button type="button" class="ghost im-b" data-cw="fresh">Start fresh</button></span></div>` : '';
  const head = `<div class="card cl-card cw-head"><div><b style="font-size:14px">Create Listing</b> <span class="muted" style="font-size:12px">Fill Amazon's flat file for a new listing — every colour and size in one file. Nothing is sent to Amazon.</span></div>`
    + `<button type="button" class="ghost im-b" data-cl="clear">Clear draft</button></div>`;
  const tabs = `<div class="seg sp-switch" id="cwSwitch" role="group" aria-label="What to create">${CW_TABS.map(([v, t, s]) => `<button type="button" class="segbtn${CL.mode === v ? ' on' : ''}" data-cw="tab" data-cw-v="${v}" aria-pressed="${CL.mode === v}">${t}<small>${s}</small></button>`).join('')}</div>`;
  let body = '';
  if (n === 1) body = cwStep1Html();
  else if (n === 2) body = (typeof sfHtml === 'function' ? sfHtml() : '') + (CL.mode === 'new' ? cwCompHtml() : cwSkuHtml()) + cwBasicsHtml()
    + (typeof bkCardHtml === 'function' ? bkCardHtml() : '')                              // (11 Dec 2026) Colour + size blocks (colour-blocks.js)
    + (CL.mode !== 'new' && typeof fyCardHtml === 'function' ? fyCardHtml() : '')        // Follow the family (family-format.js)
    + (typeof cpyHsCardHtml === 'function' ? cpyHsCardHtml() : '') + cwWriteHtml();     // (4 Dec 2026) the brand + category heading style (listing-copy.js)
  else body = cwStep3Html();
  // (11 Dec 2026, 3rd) step 3 under an existing parent: its children's measurements are read (read only, at most 30) — family-parent.js
  if (n === 3 && typeof fpEnsure === 'function') fpEnsure().catch(e => console.error('Reading the family\'s measurements', e));
  const how = CW_HOW[n] ? `<details class="cw-howto" data-cw-howto><summary>How it works — step ${n}</summary><ol>${CW_HOW[n].map(l => `<li>${cwEsc(l)}</li>`).join('')}</ol></details>` : '';
  // why Next is disabled — under it in words, each with its button; the same words when Next is hovered (a disabled button shows no title in
  // some browsers: its wrapper carries them too)
  const why = cwNextWhy(st);
  const nav = `<div class="cw-nav"><button type="button" class="ghost im-b" data-cw="back"${n > 1 ? '' : ' disabled'}>← Back</button>`
    + (n < 3 ? `<span class="cw-next-wrap" title="${cwEsc(why.map(w => w.msg).join(' · '))}"><button type="button" class="sp-main" data-cw="next" style="width:auto;padding:6px 18px"${cwCanNext(st) ? '' : ' disabled'} title="${cwEsc(why.length ? 'Next needs: ' + why.map(w => w.msg).join(' · ') : 'Next step')}">Next →</button></span>` : '')
    + `<button type="button" class="cw-link" data-cw="single" title="One colour and one size: the same steps, checks and Send to Amazon">${CL.oneSku ? 'Several colours / sizes' : 'Just one SKU?'}</button></div>`;
  box.innerHTML = `<div class="cl-wrap cw-root sp-root">${head}${pend}${tabs}${cwStepperHtml(st)}${cwStatusHtml(st)}`
    + (CL.msg && !(n === 2 && CL.msg === CL.srcMsg) ? `<div class="cw-msg muted">${cwEsc(CL.msg)}</div>` : '') + (typeof FF !== 'undefined' && FF.msg && n === 1 ? `<div class="cw-msg muted" data-ff-msg>${cwEsc(FF.msg)}</div>` : '')
    + `<div class="card cl-card cw-body" id="cwStep${n}">${how}${body}</div>${nav}${cwWhyHtml(why)}</div>`;
  if (n === 3 && typeof ffAfterDraw === 'function') ffAfterDraw();
}
const cwPendText = d => [d.pt, d.cn && d.cn.comps && d.cn.comps.length ? `${d.cn.comps.length} competitors` : '', d.src ? 'from ' + d.src : '', d.title ? 'text written' : '',
  d.savedAt ? 'saved ' + new Date(d.savedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''].filter(Boolean).join(' · ');

/* ----- opening, drafts ----- */
/** Opening: the tab remembered; an old draft only OFFERED (never filled in by itself); the saved templates listed. */
async function cwOpen() {
  let d = null;
  try { d = await clStore().get(); } catch (e) { d = null; }
  CL.mode = cwTabLoad();
  const meaningful = d && (d.title || d.src || d.pt || (d.cn && (d.cn.comps || []).length) || (d.wb && Object.values(d.wb).some(Boolean)));
  CW.pending = meaningful ? d : null;
  if (typeof ffIndexLoad === 'function') ffIndexLoad();
  // the "Amazon data: … · next refresh ~…" line (as on Listing Optimiser): the listing cache's saved copy, then the line
  if (typeof lmEnsure === 'function') Promise.resolve(lmEnsure()).then(() => { if (typeof lmAgeDraw === 'function') lmAgeDraw(); }).catch(() => { /* the line says it is reading */ });
  else if (typeof lmAgeDraw === 'function') lmAgeDraw();
}
async function cwContinue() {
  const d = CW.pending;
  CW.pending = null;
  if (!d) return;
  CL = Object.assign(clBlank(), d, { busy: '', amz: null, msg: 'Draft continued.' });
  if (CL.pt && typeof ffTemplateLoad === 'function') ffTemplateLoad(CL.pt);
  if (typeof ffDraftLoad === 'function') { if (typeof FF !== 'undefined') FF.draftLoaded = false; await ffDraftLoad(); }
  clDraw();
}
/** The saved template of this product type, when one exists (the Existing tab, after the SKU is copied). */
async function cwAutoTpl() {
  if (!CL.pt || cwTpl() || typeof ffTemplateLoad !== 'function') return null;
  const t = await ffTemplateLoad(CL.pt);
  if (t) CL.msg = `The saved ${CL.pt} template is chosen (step 1).`;
  else if (typeof FF !== 'undefined' && FF.miss && FF.miss.pt === String(CL.pt).toUpperCase()) CL.msg = `The saved ${CL.pt} template is ${FF.miss.have.join(' / ')}'s — download ${CL.pt} from ${FF.miss.brand}'s Seller Central and upload it in step 1.`;
  else if (CL.mode === 'clone') CL.msg = `No saved template for ${CL.pt} yet — upload it in step 1.`;
  clDraw();
  return t;
}

/* ----- typing and clicks ----- */
function cwRedrawSoon() {
  clearTimeout(cwRedrawSoon.t);
  cwRedrawSoon.t = setTimeout(() => {
    const a = typeof document !== 'undefined' ? document.activeElement : null;
    const sel = a && a.dataset ? (a.dataset.cwIn ? `[data-cw-in="${a.dataset.cwIn}"]` : a.dataset.cnIn ? `[data-cn-in="${a.dataset.cnIn}"]` : '') : '';
    const pos = a && a.selectionStart;
    clDraw();
    if (sel && document.querySelector) { const n = document.querySelector(sel); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* not text */ } } }
  }, typeof TG_IDLE === 'number' ? TG_IDLE : 600);
}
function cwInput(el) {
  const k = el.dataset.cwIn, wb = cwWb();
  if (k === 'tplpt') { CW.tplpt = el.value; return null; }
  // (11 Dec 2026, 3rd) the Parent SKU box: only the parent changes (family-parent.js)
  if (k === 'parentSku') { if (typeof fpSet === 'function') fpSet(el.value); else CL.parentSku = el.value; if (typeof clDraftSoon === 'function') clDraftSoon(); return cwRedrawSoon(); }
  if (k in wb) { cwHandMark(wb, k); wb[k] = el.value; }
  cwSync();
  if (typeof clDraftSoon === 'function') clDraftSoon();
  if (el.tagName === 'SELECT') return clDraw();
  return cwRedrawSoon();
}
async function cwClick(el) {
  const act = el.dataset.cw;
  if (act === 'tab') { cwSetTab(el.dataset.cwV); return clDraw(); }
  // moving between steps: the old step's messages go (each step says its own)
  const moved = () => { CL.msg = ''; if (typeof FF !== 'undefined') FF.msg = ''; };
  if (act === 'go') { CL.step = Number(el.dataset.cwN) || 1; moved(); return clDraw(); }
  if (act === 'next') { if (cwCanNext(cwStepState())) { CL.step = cwStep() + 1; moved(); } if (typeof clDraftSoon === 'function') clDraftSoon(); return clDraw(); }
  if (act === 'back') { CL.step = Math.max(1, cwStep() - 1); moved(); return clDraw(); }
  // one SKU: the same three steps, the same checks and the same send — one colour and one size (the old one-SKU form is not used)
  if (act === 'single') { CL.oneSku = !CL.oneSku; CL.msg = CL.oneSku ? 'One SKU: type one colour and one size in Step 2 — the same steps, Check rows, Check with Amazon and Send at the end.' : ''; return clDraw(); }
  if (act === 'steps') { CL.view = ''; return clDraw(); }
  if (act === 'details') { CW.details = !CW.details; return clDraw(); }
  // a reason's button: to the box that fixes it
  if (act === 'focus') { const n = typeof document !== 'undefined' && document.querySelector ? document.querySelector(`[data-cw-in="${el.dataset.cwF}"], [data-cl-in="${el.dataset.cwF}"]`) : null; if (n && n.focus) { if (n.scrollIntoView) n.scrollIntoView({ block: 'center' }); n.focus(); } return null; }
  if (act === 'continue') return cwContinue();
  if (act === 'fresh') { CW.pending = null; return clDraftClear(); }
  if (act === 'tpl') {
    const pt = el.dataset.cwPt;
    cwPtChange(pt);
    await ffTemplateLoad(pt);
    return clDraw();
  }
  if (act === 'tplpt') { const pt = String(CW.tplpt || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, ''); if (pt && typeof ffTemplatePending === 'function') await ffTemplatePending(pt); return clDraw(); }
  if (act === 'undohand') { const wb = cwWb(), k = el.dataset.cwK; if (wb.hand && wb.hand[k]) { wb[k] = (wb.handWas || {})[k] || ''; delete wb.hand[k]; delete wb.handWas[k]; } cwSync(); if (typeof clDraftSoon === 'function') clDraftSoon(); return clDraw(); }
  if (act === 'sug') { const wb = cwWb(); cwHandMark(wb, el.dataset.cwK); wb[el.dataset.cwK] = el.dataset.cwV; cwSync(); if (typeof clDraftSoon === 'function') clDraftSoon(); return clDraw(); }
  return null;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => { const el = e.target && e.target.closest ? e.target.closest('[data-cw]') : null; if (el && !el.disabled) cwClick(el); });
  document.addEventListener('input', e => { if (e.target && e.target.dataset && e.target.dataset.cwIn !== undefined && e.target.tagName !== 'SELECT') cwInput(e.target); });
  document.addEventListener('change', e => { if (e.target && e.target.dataset && e.target.dataset.cwIn !== undefined && e.target.tagName === 'SELECT') cwInput(e.target); });
  // the drop zone: a dropped file is the same as a picked one
  document.addEventListener('dragover', e => { const z = e.target && e.target.closest ? e.target.closest('[data-cw-drop]') : null; if (z) { e.preventDefault(); z.classList.add('is-over'); } });
  document.addEventListener('dragleave', e => { const z = e.target && e.target.closest ? e.target.closest('[data-cw-drop]') : null; if (z) z.classList.remove('is-over'); });
  document.addEventListener('drop', e => { const z = e.target && e.target.closest ? e.target.closest('[data-cw-drop]') : null; if (!z) return; e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f && typeof ffTemplateUpload === 'function') ffTemplateUpload(f); });
}
