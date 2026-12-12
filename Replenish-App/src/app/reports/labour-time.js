/* ==== LABOUR · ARTICLES TAB · product type → colour → stage (Ravi, 7 Dec 2026) ====
 * Reports & analysis → Labour → Articles (page shell: reports/labour-page.js). For each product type, each colour, each stage
 * (printing, cutting, stitching, QC): pieces, the usual figure (median), the best-25 % figure ("ideal")
 * and reject / waste %. The figures are worked out in the database (core.labour_making_time,
 * supabase/labour_making_time.sql; rules in docs/labour/PLAN.md); this screen only shows them.
 *
 * Errors: a read that fails shows "Could not load" with the reason and a Try again button — never an
 * empty table that looks like "no work done". A figure standing on fewer than LAB_MIN_DAYS days is
 * greyed and marked "few days", never offered as a standard.
 */
const LAB_DB = {
  url: 'https://xkpktnsdmpkwaingvdbd.supabase.co',          // ERP database (Mumbai)
  key: 'sb_publishable_niq2DDjeCaqJl3_ccv0vtQ_BS8bqQ2Q',     // its publishable key: made for browsers, opens only the doors
};
const LAB_TIMEOUT_MS = 30000;

/** The dates the page is set to, as the doors ask for them. */
function labRange() { return { p_from: LBR.from, p_to: LBR.to }; }

/** Names the dates, so an answer that arrives after the dates were changed is thrown away, not shown. */
function labRangeKey() { return LBR.from + '..' + LBR.to; }

/** Asks one of the database's labour report doors (read only). One retry after 3 s.
 * Signed-in person only: the database checks the ERP sign-in itself. Answers the raw list. */
async function labAsk(door, ask) {
  const user = typeof auth !== 'undefined' && auth && auth.currentUser;
  if (!user) throw new Error('Please sign in again.');
  const token = await user.getIdToken();
  for (let attempt = 1; ; attempt++) {
    try { return await labAskOnce(door, ask, token); }
    catch (e) { if (attempt >= 2) throw e; await new Promise(r => setTimeout(r, 3000)); }
  }
}

async function labAskOnce(door, ask, token) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), LAB_TIMEOUT_MS);
  try {
    const r = await fetch(LAB_DB.url + '/rest/v1/rpc/' + door, {
      method: 'POST', signal: stop.signal,
      headers: { apikey: LAB_DB.key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json',
        'Content-Profile': 'core', 'Accept-Profile': 'core' },
      body: JSON.stringify(ask),
    });
    if (!r.ok) throw new Error('database said ' + r.status + ': ' + (await r.text()).slice(0, 120));
    const list = await r.json();
    return Array.isArray(list) ? list : [];
  } finally { clearTimeout(timer); }
}
