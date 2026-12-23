/**
 * BUILT-IN VALUES FOR THE ERP SWITCHES (23 Dec), so a stage is set in the code and nobody edits a server's .env.
 *
 * There are two kinds of server, told apart by TIMERS=off, which the test server's deploy script already insists on:
 *
 *   the LIVE server   an empty switch stays empty, exactly as before: no screen read, no dry run, saves as they are today.
 *                     Turning something on for the live server means adding it to LIVE below, on Umesh's yes by name.
 *   the TEST server   the screen reads the page can compare are ON, dry runs are ON, and SAVES ARE OFF (its database is the live one).
 *
 * A switch that is set in the .env always wins, so any of these can be pulled back at once without a deploy.
 */
import type { Env } from './env.ts';

/** Empty on purpose. Each name added here needs Umesh's yes. */
export const LIVE: Readonly<Record<string, string>> = {};

export const TEST: Readonly<Record<string, string>> = {
  ERP_SAVES: 'off',          // the test server holds the live database's keys: it may read and try, never save
  ERP_DRY: 'on',
  ORDER_LINES: 'on',
  READ_FLOW: 'on', READ_PPC: 'on', READ_QUALITY_CONTROL: 'on', READ_SALES_ORDERS: 'on', READ_RESERVE: 'on',
};

export function withErpDefaults(base: Env, live: Readonly<Record<string, string>> = LIVE, test: Readonly<Record<string, string>> = TEST): Env {
  const own = (o: Readonly<Record<string, string>>, n: string) => (Object.prototype.hasOwnProperty.call(o, n) ? o[n] : '');
  return (n: string) => {
    const v = base(n);
    if (v !== '') return v;
    return own(base('TIMERS') === 'off' ? test : live, n);
  };
}
