/* Stand-ins for the ERP's helpers and for Amazon, over DEMO_TREE. ?who=view (may only look) or ?who=pmdb (Master
 * Database only). The things the new pages' code and the old screen's functions read by name are declared here. */
const who = new URLSearchParams(location.search).get('who');
const $ = id => document.getElementById(id);
const full = who !== 'view';
const ME = { email: 'demo@example.com', admin: full && who !== 'pmdb', mdbEdit: full, accEdit: full && who !== 'pmdb', prodEdit: full,
  tabs: who === 'pmdb' ? ['pmdb', 'ord'] : ['pmdb', 'mst', 'ord'] };
const spIsVendor = () => false;
const mdbCanEdit = () => ME.admin || ME.mdbEdit, ptCanEdit = () => ME.admin || ME.prodEdit;
const MDB_NO_EDIT = 'You can look at the master database but not change it (pretend).';
const PT_NO_EDIT = 'You can look but not change production figures (pretend).';

const PTG = { mdb: null, masters: null, press: null, ob: null, err: '' }, PT = { mdb: null, base: null, cut: null };
const QC = {}, FGI = {}, SOX = {}, PTE = {}, ACC = {}, VO = {}, GPO = { settings: null }, PTG_ALL = ['all'], PMDB_MAX = 600;
let refuseNext = false;

/* ---- the database: the object DEMO_TREE ---- */
const wait = () => new Promise(r => setTimeout(r, 300));
const copy = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const at = p => p.split('/').reduce((n, k) => (n == null ? n : n[k]), DEMO_TREE);
const set = (p, v) => { const ks = p.split('/'), last = ks.pop(); const n = ks.reduce((o, k) => (o[k] = o[k] || {}), DEMO_TREE); if (v === null) delete n[last]; else n[last] = copy(v); };
async function writing(what) {
  await wait();
  if (refuseNext) { refuseNext = false; throw new Error('The production database refused the change (pretend).'); }
  console.log('pretend write:', what);
}
const ptGet = async p => { await wait(); return copy(at(p)); };
const ptGetFresh = ptGet;
const ptPatch = async u => { await writing(u); Object.keys(u).forEach(k => set(k, u[k])); };
const ptPut = async (p, v) => { await writing(p); set(p, v); };
const ptDelete = async p => { await writing('delete ' + p); set(p, null); };
const ptCas = async (p, expect, next) => { await writing(p); if (JSON.stringify(copy(at(p))) !== JSON.stringify(expect)) return 'changed'; set(p, next); return ''; };
const mdbYnFix = r => r, ptPeek = r => PTG[r], ptMasterLanded = () => {};
const ptNeed = async () => {
  PTG.mdb = ptList(DEMO_TREE.pt_masterDB); PTG.press = ptList(DEMO_TREE.pt_pressInventory); PTG.ob = ptList(DEMO_TREE.pt_orderBook);
  PT.base = ptList(DEMO_TREE.pt_baseData); PT.cut = ptList(DEMO_TREE.pt_cuttingData);
};
const mdbUsage = sku => { const b = DEMO_USAGE[sku] || {}; return { total: Object.values(b).reduce((a, n) => a + n, 0), breakdown: b }; };

/* ---- what the old screen's functions ask of the rest of the ERP ---- */
const ptNorm = v => String(v || '').trim().toLowerCase();
const fabricTypes = () => Object.values((PTG.masters || {}).fabricType || {}).filter(f => f.active !== false);
const cutFabrics = () => fabricTypes().filter(f => f.widthIn > 0).map(f => f.desc);
const voFabWidthM = name => ((fabricTypes().find(f => f.desc === name) || {}).widthIn || 0) * 0.0254;
const PRINT_BY_WIDTH = '*';
const ptPrintRuleOf = m => Object.values((PTG.masters || {}).printRule || {}).find(r => ptNorm(r.articleType) === ptNorm(m && m.articleType) && ptNorm(r.subtype) === ptNorm(m && m.subtype)) || null;

/* ---- Amazon and the pictures, made up ---- */
/* share pages: one whose photo is found, every other one not (2 Jan) */
const PRAPI = { url: 'https://backend.demo.test/', key: 'demo' };
const realFetch = window.fetch.bind(window);
/* the real prGet asks; the script's answer has no `ok`, as in life */
window.fetch = async (url, options) => {
  const links = String(url).startsWith(PRAPI.url) && new URL(url).searchParams.get('piclinks');
  if (!links) return realFetch(url, options);
  await wait();
  return new Response(JSON.stringify({ d: links.split('|').includes('https://ibb.co/demo') ? { 'https://ibb.co/demo': location.origin + '/pic.svg' } : {}, n: 1 }));
};
const MDB_ASIN_RE = /^[A-Z0-9]{10}$/;
let MDB_ASIN = null;
const LST = {};
const lstLoad = async () => { await wait(); LST.map = new Map(Object.entries(DEMO_AMAZON)); };
const mdbAsinRepl = async () => ({ m: new Map(), err: '' });
const mdbAsinAskParents = async asins => ({ parents: new Map(asins.map(a => [a, 'B0PARENT01'])), single: new Set(), notFound: new Set(), err: '' });
const MDBIMG = { map: {}, msg: '' };
const ptImgShared = async () => {}, mdbImgCacheLoad = async () => {};
const ptImgOf = sku => MDBIMG.map[sku] || ((PTG.mdb || []).find(r => r.sku === sku) || {}).imageUrl || '';
const ptImgFill = async skus => { await wait(); skus.forEach(s => { if (!ptImgOf(s)) MDBIMG.map[s] = location.origin + '/pic.svg'; }); };
