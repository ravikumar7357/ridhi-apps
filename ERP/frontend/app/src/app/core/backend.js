/* ---------- backend call ---------- */
/* The ERP's own Apps Script reads (apiGet / replPull, "Refresh from sheet") were removed on 18 Dec 2026: nothing
 * called them since the cached snapshot (Pricing-API ReplSnap.gs) replaced the sheet read on 25 Oct. */

/* The Price Research backend. Both the Shopify tab AND India stock come through it: the Shopify
 * connection and the warehouse-workbook access live only in that script, not in this app's own. */
/* opt.timeoutMs: give up after this long, with a message that says so. Without it a call waits as long as Apps Script
 * does — which is what every caller but the Shopify orders tab still wants. opt.okUnsaid: this answer carries no `ok` when all is well. */
async function prGet(params, opt) {
  if (!PRAPI || !PRAPI.url) {
    throw new Error('No access to the Price Research backend. Its address lives in Firestore '
      + 'config/api, and this account has to be allowed to read it — ask an admin to re-save your access.');
  }
  const u = new URL(PRAPI.url);
  u.searchParams.set('key', PRAPI.key);
  Object.entries(params).forEach(([k, v]) => { if (v != null && v !== '') u.searchParams.set(k, v); });
  const ms = opt && opt.timeoutMs;
  const ctl = ms ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), ms) : 0;
  let r, text;
  try {
    r = await fetch(u, ctl ? { redirect: 'follow', signal: ctl.signal } : { redirect: 'follow' });
    text = await r.text();
  } catch (e) {
    if (ctl && ctl.signal.aborted) throw new Error(`the backend took longer than ${Math.round(ms / 1000)} s — press the button to try again.`);
    throw e;
  } finally { clearTimeout(t); }
  let d;
  try { d = JSON.parse(text); }
  catch (e) { throw new Error(`The Price Research backend returned a web page, not data (HTTP ${r.status}).`); }
  const isFine = d.ok || (opt && opt.okUnsaid && d.ok === undefined && !d.error);
  if (!isFine) throw new Error(d.error || 'Request failed');
  return d;
}

/* THE PHOTO BEHIND A SHARE PAGE (2 Jan: an ibb.co link on a SKU showed broken). The script (SkuPictures.gs) reads kommodo, imgur
 * and ibb pages, https only, and answers without an `ok`, which had made every one of these asks fail unseen since 19 Oct.
 * Gives { page as it was given: the photo's own address }. Errors: never throws; a page that could not be read is left out, with a
 * console line, and the photos of the other pages are kept. */
const PR_PAGES_IN_ONE_ASK = 40, PR_PAGES_LIMIT_MS = 30000;
const PR_READABLE_PAGE = /^https:\/\/(www\.)?(kommodo\.ai\/i\/|imgur\.com\/|ibb\.co\/)/i;
const prPageAsked = page => String(page).trim().replace(/^http:/i, 'https:').replace(/^https:\/\/m\.imgur\.com\//i, 'https://imgur.com/').replace(/\|/g, '%7C');
async function prPicturesBehind(pages) {
  const found = {};
  if (!PRAPI || !PRAPI.url) return found;
  const readable = pages.filter(page => PR_READABLE_PAGE.test(prPageAsked(page)));
  for (let i = 0; i < readable.length; i += PR_PAGES_IN_ONE_ASK) {
    const some = readable.slice(i, i + PR_PAGES_IN_ONE_ASK);
    try {
      const answer = await prGet({ piclinks: some.map(prPageAsked).join('|') }, { timeoutMs: PR_PAGES_LIMIT_MS, okUnsaid: true });
      some.forEach(page => { const photo = (answer.d || {})[prPageAsked(page)]; if (photo) found[page] = photo; });
    } catch (e) { console.warn(`The photos behind ${some.length} share page(s) could not be read, from ${some[0]} on.`, e); }
  }
  return found;
}

