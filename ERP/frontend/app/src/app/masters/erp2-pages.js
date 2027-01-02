/* ================= MASTER DATABASE AND MASTERS: THE NEW PAGES INSIDE THE ERP (Ravi, 30 Dec 2026) =================
 *
 * With the switch on, 'pmdb' and 'mst' show the new pages in place of the old two screens: same address, menu, sign-in and rights.
 * The pages are built in the ERP 2.0 project (npm run erp-build) into public/erp2/ and run in a frame of their own, so their
 * styles never touch another screen, and nothing of them is loaded until one of the two is first opened. They reach the ERP
 * only through the host object made here; every write goes through the same helpers as the old screens (history, recycle bin).
 * What the new pages have not rebuilt (custom SKUs, fabric for printing, recipe upload, printers' logins) is still done on the
 * old screens, which the new pages open; nothing is lost with the switch on (review, 30 Dec).
 *
 * THE SWITCH, off by default: localStorage erp2Setup '1' on / '0' off on this device, otherwise config/flags.erp2Setup as last
 * read at sign-in. Never for a vendor. Off, the ERP behaves exactly as before. On, the old SKU edit window, the old SKU import
 * and the PO settings window give way to the new pages.
 *
 * ERRORS: a write that did not happen rejects with a sentence, and the new page says it. A read that decides a delete (where a
 * SKU is used) fails rather than guess. Refreshing the old screens' copies after a save is quiet: the save stands. An old screen
 * that cannot read a record afresh before writing it whole keeps the new boxes from its own copy, and says so in the console.
 * Leaving with something typed, or signing out during a save, is never silent: the person is asked first. A question that cannot
 * be worked out lets the person go, as before it was there, and says so in the console: nobody is held on a page by a fault.
 */
const ERP2_PAGE = 'erp2/erp2.html';
/* what each of the two page keys opens first */
const ERP2_FIRST_SCREEN = { pmdb: 'sku', mst: '' };
/* which screens the Master Database key opens; the Masters key has the rest (ERP 2.0 frontend/frame/erpScreens.ts) */
const ERP2_DATABASE_SCREENS = ['sku', 'recipe', 'greige-rfd', 'vendors'];
const ERP2_SAVE_LIMIT_MS = 45000;
const ERP2_MIN_HEIGHT = 420;
/* sign-out goes on once the pages have asked the ERP for nothing for this long: a save is a read, then a write, then a redraw */
const ERP2_QUIET_MS = 300;
const ERP2_ASK_LEAVE = 'Close without saving?\n\nSomething on the Setup page is not saved yet. OK throws it away. Cancel goes back to it.';
/* an import asks for the recipes once for every new SKU: one read serves all asked within this long */
const ERP2_RECIPE_FRESH_MS = 30000;
let ERP2_RECIPES_AT = 0;
/* the boxes only the new pages have, on a SKU or a recipe (ERP 2.0 database/masters/erpSave.ts names the same ones);
 * besides these, each shop's Yes or No (shop-...) and a "No" said for an accessory (...There, ...-there) */
const ERP2_NEW_BOXES = ['printingType', 'hasLabel', 'label', 'others', 'tag1', 'tag2', 'tag3', 'fabricDyeing', 'fabric2Dyeing', 'fabric3Dyeing',
  'bucket', 'bucketSince', 'skuKind', 'baseCode', 'printed', 'cutSize', 'readyProduct', 'exportDesign', 'printer', 'embroidery',
  'box', 'boxSize', 'polybagType', 'polybagSize', 'accessoryLines', 'pictures'];
/* `old`: the person is on the old Master Database for a tool; `stale`: the new pages are to be read again on the way back;
 * `busy`: how many reads and saves the new pages are waiting for */
const ERP2 = { key: '', next: null, find: '', frame: null, old: false, stale: false, busy: 0 };

function erp2On() {
  try {
    if (spIsVendor()) return false;
    const mine = localStorage.getItem('erp2Setup');
    if (mine === '1') return true;
    if (mine === '0') return false;
    return localStorage.getItem('erp2FlagLast') === '1';
  } catch (e) { return false; }   /* no storage: the old screens */
}
/** Keep the flag's answer for this device (core/auth.js reads it with the other switches). */
function erp2SaveFlag(on) {
  try { if (on) localStorage.setItem('erp2FlagLast', '1'); else localStorage.removeItem('erp2FlagLast'); } catch (e) { /* no storage: stays off */ }
}

/* ---- who may open what ---- */

/* ONE TICK PER SCREEN (Ravi, 30 Dec: "change the access page according to the new masters page"). The two keys stay stored as
 * they were, and keep meaning what they meant to the database rules and the old screens. A person's record may also carry
 * setupScreens, the screens ticked for them. No list, or a key with none of its screens in it (given by a screen that knows only
 * the keys), means all of that key's screens, as before. */
const ERP2_PAGE_KEYS = ['pmdb', 'mst'];
const ERP2_TICKED_SCREENS = ['sku', 'recipe', 'greige-rfd', 'vendors', 'accessories', 'company'];
const ERP2_TICK = 'screen:';   /* marks a screen's tick among the Access page's boxes, apart from the stored keys */
const erp2PageOfScreen = screen => (ERP2_DATABASE_SCREENS.includes(screen) ? 'pmdb' : 'mst');

/** The screens one held key opens. */
function erp2ScreensOf(key, setupScreens) {
  const all = ERP2_TICKED_SCREENS.filter(screen => erp2PageOfScreen(screen) === key);
  const ticked = all.filter(screen => (setupScreens || []).includes(screen));
  return ticked.length ? ticked : all;
}

/** A record's ERP boxes as the Access page ticks them: each of the two keys becomes its screens' ticks. */
function erp2TicksOf(boxes, setupScreens) {
  return boxes.flatMap(box => (ERP2_PAGE_KEYS.includes(box) ? erp2ScreensOf(box, setupScreens).map(screen => ERP2_TICK + screen) : [box]));
}

/** The ticks as they are stored: { boxes } with the keys back, and { setupScreens } only when a held key opens less than all. */
function erp2BoxesOf(ticks) {
  const screens = ticks.filter(tick => tick.startsWith(ERP2_TICK)).map(tick => tick.slice(ERP2_TICK.length));
  const keys = ERP2_PAGE_KEYS.filter(key => screens.some(screen => erp2PageOfScreen(screen) === key));
  const boxes = [...new Set(ticks.filter(tick => !tick.startsWith(ERP2_TICK) && !ERP2_PAGE_KEYS.includes(tick)).concat(keys))];
  const narrowed = ERP2_TICKED_SCREENS.some(screen => keys.includes(erp2PageOfScreen(screen)) && !screens.includes(screen));
  return narrowed ? { boxes, setupScreens: ERP2_TICKED_SCREENS.filter(screen => screens.includes(screen)) } : { boxes };
}

/** The new pages' two keys that this person holds; no list of tabs means everything. */
const erp2HeldPages = () => ERP2_PAGE_KEYS.filter(key => !(ME.tabs && ME.tabs.length) || ME.tabs.includes(key));
/** The ticked screens this person may open. Admins, and a record with no list of tabs, open them all. */
function erp2HeldScreens() {
  const everything = ME.admin || !(ME.tabs && ME.tabs.length);
  return erp2HeldPages().flatMap(key => erp2ScreensOf(key, everything ? null : ME.setupScreens));
}
/** May this person be offered the screen? A list with no tick of its own goes by its key alone. */
function erp2MayOpen(screen) {
  return ERP2_TICKED_SCREENS.includes(screen) ? erp2HeldScreens().includes(screen) : erp2HeldPages().includes(erp2PageOfScreen(screen));
}
/** What a key opens first: its usual screen, or the first of its screens this person holds. */
function erp2FirstScreen(key) {
  const usual = ERP2_FIRST_SCREEN[key];
  if (usual === '' || erp2MayOpen(usual)) return usual;
  return erp2HeldScreens().find(screen => erp2PageOfScreen(screen) === key) || usual;
}
/** The key a screen opens under. The front page ('') takes either. */
function erp2KeyOf(screen) {
  if (screen === '') return erp2HeldPages().includes('mst') ? 'mst' : 'pmdb';
  return erp2PageOfScreen(screen);
}

/* ---- what the old screens call to give way ---- */

/** The new pages at one screen, with something to search for when a link names it: true when they were opened. */
function erp2OpenAt(screen, find) {
  if (!erp2On()) return false;
  ERP2.old = false;
  ERP2.next = screen;
  ERP2.find = find || '';
  showTab(erp2KeyOf(screen));
  return true;
}
/** The old SKU edit window and SKU import: true when the new SKU page was opened instead. */
function erp2Instead() { return erp2OpenAt('sku'); }
/** PO settings: true when Company details was opened instead. */
function erp2OpenCompany() { return erp2OpenAt('company'); }

/* ---- what the new pages have not rebuilt: the old screen, as it was ---- */

/** The old Master Database shows SKUs, recipes, fabrics and vendors together and knows nothing of the ticks, so it opens only for
 *  a person who holds all of those screens (31 Dec). */
const erp2MayOpenOld = () => ERP2_DATABASE_SCREENS.every(erp2MayOpen);
/** The old Master Database in place of the new pages, until another tab or the Back button. True when it was opened. */
function erp2OldScreen() {
  if (!erp2On() || !erp2MayOpenOld()) return false;
  ERP2.old = true;
  ERP2.stale = true;   /* what is changed there must show when they come back */
  showTab('pmdb');
  return ERP2.old;     /* false when they stayed with what they had typed */
}
/** The old table at one of its views, as picking it in the old screen's own list does. */
function erp2OldTable(view) {
  if (!erp2OldScreen()) return;
  fmSetView('table');
  $('ptmView').value = view;
  $('ptmView').dispatchEvent(new Event('change'));
}
const ERP2_OLD_TOOLS = {
  customSkus: () => erp2OldTable('custom'),
  customCodes: () => erp2OldTable('master'),
  fabricPrinting: () => erp2OldTable('fabric'),
  recipes: () => erp2OldTable('recipe'),
  fabrics: () => { if (erp2OldScreen()) fmSetView('fabric'); },
  /* a window of its own, over whatever is on screen */
  printers: () => vmOpen(),
};
/** The new pages' way to them. */
async function erp2OpenOld(tool) {
  if (spIsVendor() || !Object.prototype.hasOwnProperty.call(ERP2_OLD_TOOLS, tool)) throw new Error('This is not available on this sign-in.');
  if (tool !== 'printers' && !erp2MayOpenOld())
    throw new Error('The old screen also shows lists you have not been given. Ask an admin to tick SKU master, BOM, Greige and RFD fabric, and Vendors for you.');
  await ERP2_OLD_TOOLS[tool]();
}
if ($('erp2Back')) $('erp2Back').onclick = () => { ERP2.old = false; showTab('pmdb'); };

/* ---- leaving with something not saved (review, 31 Dec: a card or a whole bulk sheet went without a question) ---- */

/** Is something typed or being saved there? The pages' own warning for closing the tab answers, so there is one rule for both. */
function erp2HasUnsaved() {
  const pages = ERP2.frame && ERP2.frame.contentWindow;
  return !!(pages && pages.ridhiErpPages) && !pages.dispatchEvent(new Event('beforeunload', { cancelable: true }));
}
/** Asks when something would be lost. On a yes the pages are closed, so nothing asks a second time. */
function erp2AgreeToLose(isUnsaved) {
  if (!isUnsaved) return true;
  if (!confirm(ERP2_ASK_LEAVE)) return false;
  $('paneErp2').textContent = '';
  Object.assign(ERP2, { frame: null, key: '' });
  return true;
}
/** May the person go to this tab? A redraw of the tab they are on moves nothing, so it asks nothing. */
function erp2MayGoTo(which) {
  try {
    const isMoving = which !== ERP2.key || ERP2.next !== null || ERP2.old;
    return !ERP2.key || !isMoving || erp2AgreeToLose(erp2HasUnsaved());
  } catch (e) { return erp2LetGo(e); }
}
function erp2LetGo(e) {
  console.warn('[setup pages] could not tell whether something is not saved, so the person was let go:', e && e.message);
  return true;
}
/** They stay: what was asked for is forgotten. Answers the tab to show again. */
function erp2Stay() {
  Object.assign(ERP2, { next: null, find: '', old: false, stale: false });
  return ERP2.key;
}

/** Sign out waits for a save that is under way, then asks if something is still not saved. */
async function erp2MaySignOut() {
  try {
    if (!ERP2.frame) return true;
    if (ERP2.busy) await erp2WaitWithButton($('logoutBtn'));
    return erp2AgreeToLose(ERP2.busy > 0 || erp2HasUnsaved());
  } catch (e) { return erp2LetGo(e); }
}
async function erp2WaitWithButton(button) {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Finishing the save…';
  try { await erp2Quiet(); }
  finally { button.disabled = false; button.textContent = label; }
}
/** Until the pages wait for nothing, or a save has had all the time it may take. */
async function erp2Quiet() {
  const step = ERP2_QUIET_MS / 3;
  for (let waited = 0, quiet = 0; quiet < ERP2_QUIET_MS && waited < ERP2_SAVE_LIMIT_MS; waited += step) {
    await new Promise(done => setTimeout(done, step));
    quiet = ERP2.busy ? 0 : quiet + step;
  }
}
/** The same work, counted while it runs. */
const erp2Counted = work => async (...args) => {
  ERP2.busy++;
  try { return await work(...args); }
  finally { ERP2.busy--; }
};
/** A SKU action writes only at its button's press: that is counted too. */
async function erp2CountedAction(id, ask) {
  const answer = await erp2SkuAction(id, ask);
  return answer && answer.go ? Object.assign({}, answer, { go: Object.assign({}, answer.go, { run: erp2Counted(answer.go.run) }) }) : answer;
}

/* ---- the old screens' whole-record saves ---- */

const erp2IsNewBox = k => ERP2_NEW_BOXES.includes(k) || k.startsWith('shop-') || /(There|-there)$/.test(k);

/** `next`, built by an old screen from its own fields alone, with the new boxes the stored record already has, so saving it
 *  whole does not erase them. A record without any comes back as it was. Asked with the switch off too: another PC may have
 *  the new pages on. `held` is the old screen's copy, for when the database cannot be asked. */
async function erp2KeepNewBoxes(path, next, held) {
  let stored = held;
  try { stored = (await ptGetFresh(path)) || held; }
  catch (e) { console.warn('[new masters] could not read ' + path + ' afresh; its new boxes are kept from this screen\'s copy:', e); }
  return erp2WithNewBoxes(next, stored);
}

function erp2WithNewBoxes(next, stored) {
  const kept = Object.fromEntries(Object.keys(stored || {}).filter(erp2IsNewBox).map(k => [k, stored[k]]));
  return Object.assign(kept, next);
}

/** A new SKU made from a sibling takes none of the new pages' boxes: they were said for the other SKU (30 Dec). */
function erp2DropNewBoxes(rec) {
  Object.keys(rec).filter(erp2IsNewBox).forEach(k => delete rec[k]);
}

/** The same for the many recipes of one upload or seeding, read once: each record of the patch gets its new boxes back. */
async function erp2KeepNewRecipeBoxes(patch) {
  let stored = (PTG.masters || {}).recipe || {};
  try { stored = (await ptGetFresh('pt_masters/recipe')) || {}; }
  catch (e) { console.warn('[new masters] could not read the recipes afresh; their new boxes are kept from this screen\'s copy:', e); }
  Object.entries(patch).forEach(([path, next]) => {
    const was = stored[path.split('/').pop()] || {};
    Object.keys(was).filter(k => erp2IsNewBox(k) && !(k in next)).forEach(k => { next[k] = was[k]; });
  });
}

/* ---- showing the pages ---- */

/** Called by showTab for every tab: true when the new pages took this one, so the old screen is not opened. */
function erp2Show(which) {
  const pane = $('paneErp2');
  if (!pane) return false;
  ERP2.old = ERP2.old && which === 'pmdb';
  if ($('erp2Back')) $('erp2Back').classList.toggle('hide', !ERP2.old);
  const takes = Object.prototype.hasOwnProperty.call(ERP2_FIRST_SCREEN, which) && erp2On() && !ERP2.old;
  pane.classList.toggle('hide', !takes);
  if (!takes) { ERP2.key = ''; ERP2.next = null; ERP2.find = ''; return false; }
  $('panePmdb').classList.add('hide');
  $('paneMst').classList.add('hide');
  /* the same tab drawn again (a background read landing) leaves the person on the screen they are on */
  const screen = ERP2.next !== null ? ERP2.next : ERP2.key === which ? null : erp2FirstScreen(which);
  ERP2.key = which;
  ERP2.next = null;
  erp2Open(screen, ERP2.find);
  ERP2.find = '';
  return true;
}

/** `screen` null = leave the pages where they are. */
function erp2Open(screen, find) {
  if (ERP2.stale) ERP2.frame = null;   /* loaded anew below, so it reads what the old screen changed */
  ERP2.stale = false;
  if (!ERP2.frame) erp2Load(screen || '', find);
  else if (screen !== null) {
    const pages = ERP2.frame.contentWindow && ERP2.frame.contentWindow.ridhiErpPages;
    if (pages) pages.show(screen, find); else erp2Src(ERP2.frame, screen, find);   /* still loading: start it at that screen */
  }
  window.scrollTo(0, 0);
  erp2Fit();
  setTimeout(erp2Fit, 0);   /* again once the header has settled */
}
const erp2Src = (frame, screen, find) => {
  frame.src = ERP2_PAGE + '#masters' + (screen ? '/' + screen + (find ? '/' + encodeURIComponent(find) : '') : '');
};

/** The first opening: the host is handed over, then the page's files are fetched. */
function erp2Load(screen, find) {
  const pane = $('paneErp2');
  window.ridhiErpHost = erp2Host();
  pane.textContent = '';
  const frame = document.createElement('iframe');
  frame.id = 'erp2Frame';
  frame.title = 'Masters';
  frame.style.cssText = 'display:block;width:100%;border:0';
  frame.addEventListener('load', () => {
    if (frame.contentWindow && frame.contentWindow.ridhiErpPages) return erp2Fit();
    /* the files did not arrive: say so, and let the next opening try again */
    ERP2.frame = null;
    ERP2.key = '';
    pane.textContent = 'The Masters pages could not be loaded. Check the internet, then open Master Database or Masters again.';
  });
  erp2Src(frame, screen, find);
  ERP2.frame = frame;
  pane.appendChild(frame);
  window.addEventListener('resize', erp2Fit);
}

/** The frame fills the window below the ERP's header, above the phone's bottom bar. */
function erp2Fit() {
  if (!ERP2.frame || !ERP2.key) return;
  const bar = $('mobBar');
  const room = window.innerHeight - ERP2.frame.getBoundingClientRect().top - (bar ? bar.offsetHeight : 0);
  ERP2.frame.style.height = Math.max(ERP2_MIN_HEIGHT, Math.floor(room)) + 'px';
}

/* ---- the host: the new pages' only way into the ERP ---- */

function erp2Host() {
  const vendor = spIsVendor();
  const right = name => !vendor && !!ME[name];
  const user = { email: ME.email, pages: erp2HeldPages(), screens: erp2HeldScreens(),
    rights: { admin: right('admin'), mdbEdit: right('mdbEdit'), accEdit: right('accEdit'), prodEdit: right('prodEdit') } };
  const calls = {
    get: async path => { const v = await erp2Reach(() => ptGet(path)); return v === undefined ? null : v; },
    patch: updates => erp2Write(Object.keys(updates), () => ptPatch(updates, { timeoutMs: ERP2_SAVE_LIMIT_MS })),
    put: (path, value) => erp2Write([path], () => ptPut(path, value)),
    remove: path => erp2Write([path], () => ptDelete(path)),
    cas: (path, expect, next) => erp2Write([path], () => ptCas(path, expect, next)),
    skuUsage: erp2SkuUsage,
    skuAction: erp2CountedAction,
    picturesBehind: prPicturesBehind,
    openOld: erp2OpenOld,
    fillFromRecipe: erp2FillFromRecipe,
    fillSkusFromRecipes: erp2FillSkusFromRecipes,
  };
  return Object.assign({ user }, Object.fromEntries(Object.entries(calls).map(([name, work]) => [name, erp2Counted(work)])));
}

/** A lost connection comes out of the browser as "Failed to fetch": put it in words. Every other error is already a sentence. */
async function erp2Reach(ask) {
  try { return await ask(); }
  catch (e) {
    if (e && (e.name === 'TypeError' || e.name === 'AbortError' || e.name === 'TimeoutError'))
      throw new Error('The ERP did not answer. Check the internet, press Reload and see whether it was saved.');
    throw e;
  }
}
/** A write, then the old screens' copies brought up to date, after a failure too (a save that timed out may have arrived). */
async function erp2Write(paths, write) {
  try { return await erp2Reach(write); }
  finally { await erp2Refresh(paths); }
}

async function erp2ReadSkus() {
  PTG.mdb = ptList(await ptGet('pt_masterDB')).map(mdbYnFix);
  PTG.mdbAt = Date.now();
  PT.mdb = PTG.mdb;
}
async function erp2ReadMasters() {
  PTG.masters = (await ptGet('pt_masters')) || {};
  ERP2_RECIPES_AT = Date.now();
  RECIPE_IX = { src: null, map: null };   /* the width and printing-rule indexes rebuild themselves from the new copy */
}
/** Only the copies this page had already read are read again; the others are read when a screen first asks. */
async function erp2Refresh(paths) {
  const under = node => paths.some(p => p === node || String(p).startsWith(node + '/'));
  try {
    if (under('pt_masterDB') && (ptPeek('mdb') || PT.mdb)) await erp2ReadSkus();
    if (under('pt_masters') && ptPeek('masters')) await erp2ReadMasters();
    if (under('pt_poSettings') && GPO.settings) GPO.settings = (await ptGet('pt_poSettings')) || {};
    ptMasterLanded();
  } catch (e) {
    console.warn('[new masters] the save stands, but the other screens keep their earlier copy until Refresh:', e);
  }
}

/** Where a SKU is in use, read afresh: a SKU is never deleted on a list that could not be read. */
async function erp2SkuUsage(sku) {
  await ptNeed(PTG_ALL, { why: 'masters delete', force: true });
  if (PTG.err) throw new Error(`Could not read where ${sku} is used: ${PTG.err}`);
  const [checks, issue] = await erp2Reach(() => Promise.all([ptGet('pt_qcChecks'), ptGet('pt_qcIssuance')]));
  QC.checks = ptList(checks);
  QC.issue = ptList(issue);
  return mdbUsage(sku);
}

/** A new SKU takes its blank boxes from the recipe, as the old New SKU window does. */
async function erp2FillFromRecipe(record) {
  if (Date.now() - ERP2_RECIPES_AT > ERP2_RECIPE_FRESH_MS) await erp2Reach(erp2ReadMasters);
  return erp2WithBomBoxes(recipeFill(record).rec);
}
/** A saved recipe fills the blank boxes of its SKUs, as the old recipe save does. Answers how many SKUs. */
async function erp2FillSkusFromRecipes(recipeKeys) {
  await erp2Reach(() => Promise.all([erp2ReadMasters(), erp2ReadSkus()]));
  const filled = await recipeFillBlanks(recipeKeys);
  if (filled.err) throw new Error(filled.err);
  return filled.skus;
}
