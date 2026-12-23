/* Failure alerts, the database watch and the "is the server healthy" rule.
 *
 * sendAlert(text, key): posts to Telegram when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set, otherwise only logs.
 * The same key (the text itself when no key is given) goes out at most once per 30 minutes. Never throws. */

type Log = (line: object) => void;
type Fetch = (url: string, init: RequestInit) => Promise<{ ok: boolean; status: number }>;
export type SendAlert = (text: string, key?: string) => Promise<'sent' | 'logged' | 'duplicate' | 'error'>;

export const DEDUP_MS = 30 * 60_000;
export const DB_STALE_MS = 3 * 60_000;
export const PING_LIMIT_MS = 5_000;
/** A ping still unanswered after this long is given up, so a dead connection cannot hide that the database is back. */
export const PING_FORGET_MS = 5 * 60_000;

export interface AlerterOpts {
  env: (name: string) => string | undefined;
  log: Log;
  fetch?: Fetch;
  now?: () => number;
}

/** Can an alert reach a person? Says only yes or no, so it is safe to show in /health. */
export function alertsOn(env: AlerterOpts['env']): boolean {
  return !!env('TELEGRAM_BOT_TOKEN') && !!env('TELEGRAM_CHAT_ID');
}

export function makeAlerter(o: AlerterOpts): SendAlert {
  const sent = new Map<string, number>();
  const now = o.now || Date.now;
  const doFetch: Fetch = o.fetch || ((url, init) => fetch(url, init));
  return async function sendAlert(text, key) {
    try {
      const t = String(text).slice(0, 3500);
      const k = key ?? t;
      const n = now();
      const last = sent.get(k);
      if (last !== undefined && n - last < DEDUP_MS) return 'duplicate';
      sent.set(k, n);
      for (const [old, at] of sent) if (n - at >= DEDUP_MS) sent.delete(old);   // keep the map small
      const token = o.env('TELEGRAM_BOT_TOKEN'), chat = o.env('TELEGRAM_CHAT_ID');
      o.log({ alert: t });
      if (!token || !chat) return 'logged';
      const r = await doFetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, text: t }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) { o.log({ warn: 'alert not delivered', status: r.status }); return 'error'; }
      return 'sent';
    } catch (e) {
      try { o.log({ warn: 'alert not delivered', error: String((e as Error)?.message || e).slice(0, 200) }); } catch { /* ignore */ }
      return 'error';
    }
  };
}

/** A job failed: say which one and why. One message per job in 30 minutes, even when its error text changes each time. */
export function alertJobFailed(send: SendAlert, r: { job: string; error?: string }): void {
  const why = String(r.error || 'no error text').replace(/\s+/g, ' ').trim().slice(0, 150);
  void send(`R-one backend: job ${r.job} failed: ${why}`, 'job-failed:' + r.job);
}

interface Ping { ok: boolean; ms: number; error?: string }
export interface DbWatchOpts {
  ping: () => Promise<Ping>;
  alert: (text: string) => unknown;
  log: Log;
  now?: () => number;
  limitMs?: number;
}

/** Watches the database link. check() is called at start and every minute; it never throws and never takes longer than the limit.
 *  Only one ping is out at a time: a link that never answers must not use up the connections staff saves need. */
export function makeDbWatch(o: DbWatchOpts) {
  const now = o.now || Date.now, limitMs = o.limitMs ?? PING_LIMIT_MS;
  let last: { ok: boolean; ms?: number } = { ok: false };
  let lastOkAt: number | null = null, wasOk: boolean | null = null;
  let out: { answer: Promise<Ping>; since: number } | null = null;
  let checking = false;

  function ask(): Promise<Ping> {
    if (out && now() - out.since < PING_FORGET_MS) return out.answer;   // the last one has not answered yet: wait for it, send no second
    const mine = { since: now(), answer: Promise.resolve<Ping>({ ok: false, ms: 0 }) };
    out = mine;
    mine.answer = (async (): Promise<Ping> => {
      try { return await o.ping(); }
      catch (e) { return { ok: false, ms: 0, error: String((e as Error)?.message || e) }; }
      finally { if (out === mine) out = null; }
    })();
    return mine.answer;
  }

  async function check(): Promise<void> {
    if (checking) return;
    checking = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const late = new Promise<Ping>(resolve => {
        timer = setTimeout(() => resolve({ ok: false, ms: limitMs, error: `no answer in ${limitMs} ms` }), limitMs);
      });
      const r = await Promise.race([ask(), late]);
      last = { ok: r.ok, ms: r.ms };
      if (r.ok) lastOkAt = now();
      else {
        o.log({ warn: 'database ping failed', error: String(r.error || '').slice(0, 200) });
        void o.alert('R-one backend: database link is failing');   // each failed check, the first one too; the alerter lets one through per 30 minutes
      }
      if (wasOk === false && r.ok) void o.alert('R-one backend: database link recovered');
      wasOk = r.ok;
    } finally { clearTimeout(timer); checking = false; }
  }

  return { check, state: () => ({ last, lastOkAt }) };
}

/* Healthy unless the database link is configured and its last ping failed, or no ping has succeeded for 3 minutes. */
export function isHealthy(s: { dbConfigured: boolean; lastOk: boolean; lastOkAt: number | null; now: number }): boolean {
  if (!s.dbConfigured) return true;
  if (!s.lastOk) return false;
  if (s.lastOkAt === null || s.now - s.lastOkAt > DB_STALE_MS) return false;
  return true;
}
