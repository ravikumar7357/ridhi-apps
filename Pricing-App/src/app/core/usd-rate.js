/* ================= CORE · USD RATE: today's US dollar → rupee rate from Frankfurter =================
 * Screens: New Product (its ₹ | $ switch and every ₹ figure on it).
 * Does: asks Frankfurter (api.frankfurter.dev — free, no account or key; the European Central Bank's rates,
 * published on working days) what one US dollar is in rupees. Ravi asked on 12 Dec 2026 for the conversion to
 * update by itself; the USD → INR box in Settings stays as the backup.
 * Errors: a background check that never throws. An ask that fails or takes over USD_RATE_WAIT_MS is tried once
 * more after USD_RATE_RETRY_MS; if that fails too it gives null with a console line, and the screen uses the
 * Settings rate and says so.
 * Main functions: fetchUsdRate. */

const USD_RATE_URL = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR';
const USD_RATE_WAIT_MS = 6000;    // how long one ask may take
const USD_RATE_RETRY_MS = 2000;   // the pause before the one retry
const USD_RATE_SANE = { low: 50, high: 200 };   // a rupee rate outside this is a broken answer, not a market move

// Today's rate as { inr, date } (date = the day the bank published it, YYYY-MM-DD), or null when it cannot be had.
async function fetchUsdRate(fetchFn = fetch, retryPauseMs = USD_RATE_RETRY_MS) {
  const first = await askUsdRateOnce(fetchFn);
  if (first) return first;
  await new Promise(resolve => setTimeout(resolve, retryPauseMs));
  const second = await askUsdRateOnce(fetchFn);
  if (!second) console.warn('USD rate: Frankfurter could not be reached — the Settings rate is used.');
  return second;
}

// One ask with a time limit; null when it fails or the answer holds no sensible rupee rate.
async function askUsdRateOnce(fetchFn) {
  try {
    const res = await fetchFn(USD_RATE_URL, { signal: AbortSignal.timeout(USD_RATE_WAIT_MS) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const inr = Number(data && data.rates && data.rates.INR);
    if (!(inr > USD_RATE_SANE.low && inr < USD_RATE_SANE.high)) throw new Error('no sensible INR rate in the answer');
    return { inr, date: String(data.date || '') };
  } catch (e) {
    console.warn('USD rate: one ask failed —', e.message || e);
    return null;
  }
}
