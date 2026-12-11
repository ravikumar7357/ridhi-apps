import { BRANDS, brandName, type BrandId } from "@/lib/brands";
import { checkSignIn, credentialSettings, getOrder, mcfConfigured, McfError, readFbaInventory, readRecentOrders, withDeadline, type McfOrderSummary } from "@/lib/mcf";

/*
 * The Admin page's "Amazon connection check" (9 Dec 2026): for each seller account, whether its settings are
 * there (yes/no, never a value), whether Amazon lets it sign in, its FBA stock and its latest MCF orders.
 * It only reads: it never places, changes or cancels an order. The only POST is the sign-in itself (LWA).
 * Both accounts are checked at the same time with small page sizes, inside one time limit, so the button
 * answers within about 9 seconds.
 */

type Part<T> = ({ ok: true } & T) | { ok: false; error: string };

export type AccountCheck = {
  account: BrandId;
  name: string;
  /** The brands that ship from this seller account (My Whimsical Corner from Cotton Print Club's). */
  brands: string[];
  settings: { name: string; set: boolean }[];
  sharedPair: boolean;
  configured: boolean;
  signIn: Part<object>;
  stock: Part<{ count: number; complete: boolean; first: { sellerSku: string; productName: string | null; fulfillable: number }[] }> | null;
  /**
   * recent: newest first, of what was read. firstPageOnly: Amazon had more pages than the one read, so these
   * are the latest on the first page Amazon returned, not necessarily the account's latest orders.
   */
  orders: Part<{ recent: McfOrderSummary[]; firstPageOnly: boolean; newest: { id: string; status: string; carrier: string | null; trackingNumber: string | null } | null }> | null;
};

const CHECK_MS = 8_500;
const ORDERS_SINCE_DAYS = 30;

const plain = (error: unknown) => (error instanceof McfError ? error.message : "Amazon could not be reached. Try again in a minute.");

async function checkAccount(account: BrandId, now: Date): Promise<AccountCheck> {
  const { settings, sharedPair } = credentialSettings(account);
  const result: AccountCheck = {
    account,
    name: brandName(account),
    brands: BRANDS.filter((brand) => brand.sellerAccount === account).map((brand) => brand.name),
    settings,
    sharedPair,
    configured: mcfConfigured(account),
    signIn: { ok: false, error: "Not set up: the keys for this account are not all set, so Amazon was not asked." },
    stock: null,
    orders: null,
  };
  if (!result.configured) return result;
  try {
    // Always a fresh sign-in (never a cached token), so "OK" means the keys work now.
    await checkSignIn(account);
    result.signIn = { ok: true };
  } catch (error) {
    result.signIn = { ok: false, error: plain(error) };
    return result;
  }

  const [stock, orders] = await Promise.all([
    readFbaInventory(account, { maxPages: 3 }).then(
      ({ items, complete }) => ({ ok: true as const, count: items.length, complete, first: items.slice(0, 10).map((item) => ({ sellerSku: item.sellerSku, productName: item.productName, fulfillable: item.fulfillable })) }),
      (error: unknown) => ({ ok: false as const, error: plain(error) }),
    ),
    (async () => {
      try {
        const { orders: read, more } = await readRecentOrders(account, new Date(now.getTime() - ORDERS_SINCE_DAYS * 24 * 60 * 60 * 1000), { maxPages: 1 });
        const recent = [...read].sort((a, b) => (b.date ? Date.parse(b.date) : 0) - (a.date ? Date.parse(a.date) : 0)).slice(0, 5);
        let newest: { id: string; status: string; carrier: string | null; trackingNumber: string | null } | null = null;
        if (recent[0]) {
          const order = await getOrder(account, recent[0].id);
          const pack = order?.packages.find((candidate) => candidate.trackingNumber) ?? order?.packages[0];
          newest = { id: recent[0].id, status: order?.status ?? recent[0].status, carrier: pack?.carrierCode ?? null, trackingNumber: pack?.trackingNumber ?? null };
        }
        return { ok: true as const, recent, firstPageOnly: more, newest };
      } catch (error) {
        return { ok: false as const, error: plain(error) };
      }
    })(),
  ]);
  result.stock = stock;
  result.orders = orders;
  return result;
}

/** Checks every seller account (Ridhi, Cotton Print Club) at the same time. Read-only. */
export async function amazonConnectionCheck(now = new Date()): Promise<AccountCheck[]> {
  const accounts = [...new Set(BRANDS.map((brand) => brand.sellerAccount))] as BrandId[];
  return withDeadline(CHECK_MS, () => Promise.all(accounts.map((account) => checkAccount(account, now))));
}
