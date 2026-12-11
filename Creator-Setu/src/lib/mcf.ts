import { AsyncLocalStorage } from "node:async_hooks";
import { countryCodeForName } from "@/lib/countries";
import { isBrandId, sellerAccountOf, type BrandId } from "@/lib/brands";

/**
 * Amazon Multi-Channel Fulfillment through the Selling Partner API
 * (Fulfillment Outbound, version 2020-07-01, and FBA Inventory v1 for stock). Server-side only.
 *
 * Switched on per seller account (My Whimsical Corner ships from Cotton Print Club's, with its token):
 *   SPAPI_LWA_CLIENT_ID, SPAPI_LWA_CLIENT_SECRET  the app's credentials, shared by both seller accounts
 *   SPAPI_LWA_CLIENT_ID_RIDHI, SPAPI_LWA_CLIENT_SECRET_RIDHI (and ..._COTTON_PRINT_CLUB) only when an account
 *                                                 has its own app; these win, and the shared pair is used
 *                                                 when they are missing (9 Dec 2026 on the Droplet: shared)
 *   SPAPI_REFRESH_TOKEN_RIDHI, SPAPI_REFRESH_TOKEN_COTTON_PRINT_CLUB
 *                                                 one self-authorised token per seller account
 *   SPAPI_BASE_URL   default https://sellingpartnerapi-na.amazon.com
 *                    (https://sandbox.sellingpartnerapi-na.amazon.com for Amazon's sandbox)
 *   SPAPI_LWA_URL    default https://api.amazon.com/auth/o2/token
 * No AWS signing is needed since October 2023: an LWA access token per request is enough.
 * No key, token or secret ever leaves the server: error messages are scrubbed of them (see McfError).
 *
 * The portal makes the order id itself (the same CGE-... reference the bulk
 * file uses), because creating an order returns no id. Amazon's answers come
 * back through syncAmazonOrders (src/lib/mcf-flow.ts), which feeds them to
 * the same applyTracking the tracking import uses.
 */
const MARKETPLACE_US = "ATVPDKIKX0DER";
const OUTBOUND = "/fba/outbound/2020-07-01";
const INVENTORY = "/fba/inventory/v1/summaries";
const USER_AGENT = "CreatorSetu/1.0 (Language=TypeScript)";

const baseUrl = () => (process.env.SPAPI_BASE_URL?.trim() || "https://sellingpartnerapi-na.amazon.com").replace(/\/+$/, "");
const tokenUrl = () => process.env.SPAPI_LWA_URL?.trim() || "https://api.amazon.com/auth/o2/token";
const accountSuffix = (brandId: BrandId) => sellerAccountOf(brandId).toUpperCase().replace(/-/g, "_");
const refreshTokenEnv = (brandId: BrandId) => `SPAPI_REFRESH_TOKEN_${accountSuffix(brandId)}`;
/** The seller account's own app if it has one, otherwise the shared app. */
function clientCredentials(brandId: BrandId): { id: string; secret: string } {
  const ownId = process.env[`SPAPI_LWA_CLIENT_ID_${accountSuffix(brandId)}`]?.trim();
  const ownSecret = process.env[`SPAPI_LWA_CLIENT_SECRET_${accountSuffix(brandId)}`]?.trim();
  if (ownId && ownSecret) return { id: ownId, secret: ownSecret };
  return { id: process.env.SPAPI_LWA_CLIENT_ID?.trim() ?? "", secret: process.env.SPAPI_LWA_CLIENT_SECRET?.trim() ?? "" };
}

/** Whether one-click Amazon orders are switched on for this brand. */
export function mcfConfigured(brandId: string): boolean {
  if (!isBrandId(brandId)) return false;
  const client = clientCredentials(brandId);
  return Boolean(client.id && client.secret && process.env[refreshTokenEnv(brandId)]?.trim());
}

/**
 * Which settings a seller account has, as yes/no only (never a value), and whether it signs in with the
 * shared app pair. For the Admin page's Amazon connection check.
 */
export function credentialSettings(brandId: BrandId): { settings: { name: string; set: boolean }[]; sharedPair: boolean } {
  const suffix = accountSuffix(brandId);
  const names = [`SPAPI_LWA_CLIENT_ID_${suffix}`, `SPAPI_LWA_CLIENT_SECRET_${suffix}`, "SPAPI_LWA_CLIENT_ID", "SPAPI_LWA_CLIENT_SECRET", refreshTokenEnv(brandId), "SPAPI_BASE_URL"];
  const settings = names.map((name) => ({ name, set: Boolean(process.env[name]?.trim()) }));
  return { settings, sharedPair: !(settings[0].set && settings[1].set) };
}

const tokens = new Map<BrandId, { value: string; expiresAt: number }>();
/** Forgets the access tokens Amazon gave, so the next call signs in again (for tests). */
export function clearTokenCache(): void {
  tokens.clear();
}

/** Values that must never appear in a message: every SP-API key, secret and token, and the access tokens in use. */
function hideSecrets(message: string): string {
  const secrets = Object.entries(process.env)
    .filter(([name]) => name.startsWith("SPAPI_") && name !== "SPAPI_BASE_URL" && name !== "SPAPI_LWA_URL")
    .map(([, value]) => value?.trim() ?? "");
  for (const token of tokens.values()) secrets.push(token.value);
  let out = message;
  // Also as written in a form body or a URL ("|" becomes "%7C"), in case an answer echoes the sign-in request.
  const forms = secrets.filter((secret) => secret.length >= 4).flatMap((secret) => [secret, encodeURIComponent(secret), new URLSearchParams({ v: secret }).toString().slice(2)]);
  for (const form of [...new Set(forms)].sort((x, y) => y.length - x.length)) out = out.split(form).join("[hidden]");
  return out;
}

export class McfError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    /**
     * Amazon's error code, or ours: "lwa" when the sign-in itself failed (bad or expired keys), "network" or
     * "timeout" when Amazon did not answer, "deadline" when no time was left to ask, "bad-reference" when an
     * order id was refused before anything was sent.
     */
    readonly code: string | null = null,
    /** A "timeout" that happened because the shared deadline (withDeadline) cut the request short. */
    readonly cutByDeadline = false,
  ) {
    // Whatever Amazon or a proxy echoes back, a key or token never reaches a gift, a log or the browser.
    super(hideSecrets(message));
  }
}

/**
 * The run ran out of time: no time was left to ask ("deadline"), or the request was cut off by the shared
 * deadline ("timeout" with cutByDeadline). Callers write no error on the gift for it, but they treat the two
 * differently: see neverAsked. A cut-off order request may still have reached Amazon (mcf-flow handles that).
 * A try that ran into its own limit (RETRY.attemptMs) with the deadline still ahead is not out of time: that
 * is Amazon itself being too slow, and callers write it as an error ("could not be reached in time").
 */
export function isOutOfTime(error: unknown): boolean {
  return error instanceof McfError && (error.code === "deadline" || (error.code === "timeout" && error.cutByDeadline));
}

/**
 * Out of time before the request was sent (code "deadline"): Amazon was never asked, so the call says nothing
 * about Amazon. A cut-off request ("timeout") was sent and Amazon did not answer in the time there was: that
 * counts against a gift (mcf-auto counts a try, the hourly check moves the gift to the back of its queue).
 */
export function neverAsked(error: unknown): boolean {
  return error instanceof McfError && error.code === "deadline";
}

/**
 * Amazon has no order with this reference. Amazon answers that with 404 or,
 * in the 2020-07-01 version, with a 400 "InvalidInput" whose message says the
 * order was not found; a refused sign-in is never read as "no such order".
 */
function isNotFound(error: unknown): boolean {
  if (!(error instanceof McfError) || error.code === "lwa") return false;
  return error.status === 404 || (error.status === 400 && /not\s*found|unable to get order/i.test(error.message));
}

/*
 * Retries. Busy (429), server trouble (500, 502, 503, 504), a dropped connection or a slow answer are tried
 * again after a short, growing, slightly random wait (Amazon's Retry-After wins when it sends one), at most
 * RETRY.attempts times and never past the deadline, so a button press stays under about 9 seconds (the same
 * code runs on Netlify, whose functions stop at 10). Nothing is retried for ever. A refusal (any other 4xx)
 * is never retried: Amazon's message goes back as it is. Placing an order is retried only after a 429
 * (throttled: Amazon did not process it); after a 5xx or a timeout Amazon may have taken it, so mcf-flow
 * asks Amazon (getOrder) before anything else happens.
 */
export const RETRY = { attempts: 3, baseMs: 500, maxWaitMs: 3_000, attemptMs: 8_000, minAttemptMs: 1_000, minOrderMs: 4_000, defaultDeadlineMs: 8_500 };
const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const UNREACHABLE = "Amazon could not be reached. Try again in a minute.";
// Worded like UNREACHABLE on purpose: automatic orders count both as "could not be reached" (mcf-auto).
const TOO_SLOW = "Amazon could not be reached in time. Try again in a minute.";

const deadlines = new AsyncLocalStorage<number>();
/**
 * Runs Amazon calls under one shared time limit (milliseconds from now). A call outside one gets
 * RETRY.defaultDeadlineMs of its own. Inside an outer limit already in force the earlier of the two wins:
 * a nested call can narrow the time, never extend it.
 */
export function withDeadline<T>(ms: number, run: () => Promise<T>): Promise<T> {
  const outer = deadlines.getStore();
  const own = Date.now() + ms;
  return deadlines.run(outer === undefined ? own : Math.min(outer, own), run);
}
const deadlineNow = () => deadlines.getStore() ?? Date.now() + RETRY.defaultDeadlineMs;

type RetryMode = "all" | "throttled-only";

/** How long to wait before the next try: Amazon's Retry-After (seconds or a date) if given, otherwise a doubling wait with jitter. */
function waitBefore(attempt: number, retryAfter: string | null): number {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
    const at = Date.parse(retryAfter);
    if (Number.isFinite(at)) return Math.max(0, at - Date.now());
  }
  return Math.min(RETRY.maxWaitMs, RETRY.baseMs * 2 ** (attempt - 1)) + Math.random() * (RETRY.baseMs / 2);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Whether there is time to wait this long and still make one more try before the deadline. */
const timeFor = (wait: number, deadline: number, minMs: number) => Date.now() + wait + minMs <= deadline;

/**
 * One request with bounded retries. Returns Amazon's last answer (the caller reads its message), or throws an
 * McfError when Amazon never answered. Nothing is sent once less than RETRY.minAttemptMs is left. Placing an
 * order needs RETRY.minOrderMs: with less, Amazon could take it but we would stop waiting for the answer and
 * then say it failed, so the order is not sent at all and the team is told to try again.
 */
async function fetchWithRetry(url: string, init: { method: string; headers: Record<string, string>; body?: string }, deadline: number, mode: RetryMode): Promise<Response> {
  let lastError: McfError | null = null;
  const minMs = mode === "throttled-only" ? RETRY.minOrderMs : RETRY.minAttemptMs;
  for (let attempt = 1; attempt <= RETRY.attempts; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining < minMs) throw lastError ?? new McfError(TOO_SLOW, null, "deadline");
    let response: Response;
    // With less time left than one try's own limit, a timeout means the shared deadline cut the request.
    const cutByDeadline = remaining < RETRY.attemptMs;
    try {
      response = await fetch(url, { ...init, signal: AbortSignal.timeout(Math.min(RETRY.attemptMs, remaining)), cache: "no-store" });
    } catch (error) {
      const slow = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      lastError = new McfError(slow ? TOO_SLOW : UNREACHABLE, null, slow ? "timeout" : "network", slow && cutByDeadline);
      // An order may have reached Amazon even though the answer did not: never sent again from here.
      if (mode === "throttled-only" || attempt === RETRY.attempts) throw lastError;
      const wait = waitBefore(attempt, null);
      if (!timeFor(wait, deadline, minMs)) throw lastError;
      await sleep(wait);
      continue;
    }
    const retryable = mode === "throttled-only" ? response.status === 429 : RETRYABLE.has(response.status);
    if (!retryable || attempt === RETRY.attempts) return response;
    const wait = waitBefore(attempt, response.headers.get("retry-after"));
    if (!timeFor(wait, deadline, minMs)) return response;
    // Let the unread answer go without waiting on it.
    void response.body?.cancel().catch(() => undefined);
    await sleep(wait);
  }
  throw lastError ?? new McfError(UNREACHABLE, null, "network");
}

/** An LWA access token for the brand's seller account, reused until five minutes before it expires. */
async function accessToken(brandId: BrandId, deadline = deadlineNow()): Promise<string> {
  const cached = tokens.get(brandId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const client = clientCredentials(brandId);
  const response = await fetchWithRetry(
    tokenUrl(),
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: process.env[refreshTokenEnv(brandId)]?.trim() ?? "", client_id: client.id, client_secret: client.secret }).toString(),
    },
    deadline,
    "all",
  );
  const body = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!response.ok || !body.access_token) throw new McfError(`Amazon refused the sign-in for ${brandId}: ${body.error_description ?? response.status}. Check the SP-API keys.`, response.status, "lwa");
  tokens.set(brandId, { value: body.access_token, expiresAt: Date.now() + Math.max(60, (body.expires_in ?? 3600) - 300) * 1000 });
  return body.access_token;
}

/**
 * Signs in to the brand's seller account afresh (its cached token is dropped first), so a success proves the
 * keys work now. Throws Amazon's refusal. Reads nothing else. For the Admin connection check.
 */
export async function checkSignIn(brandId: BrandId): Promise<void> {
  tokens.delete(brandId);
  await accessToken(brandId);
}

type AmazonErrors = { errors?: { code?: string; message?: string; details?: string }[] };

/** One SP-API call with the brand's token. path is the full API path with its query (/fba/outbound/2020-07-01/..., /fba/inventory/v1/...). */
async function call<T>(brandId: BrandId, method: "GET" | "POST" | "PUT", path: string, body?: unknown, options: { retry?: RetryMode } = {}): Promise<T> {
  const deadline = deadlineNow();
  const response = await fetchWithRetry(
    `${baseUrl()}${path}`,
    {
      method,
      headers: {
        "x-amz-access-token": await accessToken(brandId, deadline),
        "x-amz-date": new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""),
        "user-agent": USER_AGENT,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    deadline,
    options.retry ?? "all",
  );
  const text = await response.text().catch(() => "");
  // A gateway page (HTML) instead of JSON is read as "no body", not a crash.
  let parsed: T & AmazonErrors;
  try {
    parsed = (text ? JSON.parse(text) : {}) as T & AmazonErrors;
  } catch {
    parsed = {} as T & AmazonErrors;
  }
  if (!response.ok || (parsed.errors && parsed.errors.length > 0)) {
    const message = parsed.errors?.map((error) => [error.message, error.details].filter(Boolean).join(" ")).join(" ") || `Amazon answered ${response.status}.`;
    throw new McfError(message, response.status, parsed.errors?.[0]?.code ?? null);
  }
  return parsed;
}


export type McfAddress = { name: string; addressLine1: string; addressLine2: string | null; city: string; stateOrRegion: string; postalCode: string; countryCode: string; phone: string | null };
export type McfItem = { sellerSku: string; sellerFulfillmentOrderItemId: string; quantity: number };

/** Amazon wants the two-letter country; the portal stores "United States". */
export function countryCode(country: string): string | null {
  const value = country.trim().toLowerCase();
  if (["us", "usa", "united states", "united states of america", "u.s.", "u.s.a."].includes(value)) return "US";
  if (/^[a-z]{2}$/.test(value)) return value.toUpperCase();
  // Any name from the gift forms' Country dropdown ("Germany" -> "DE").
  return countryCodeForName(country);
}

/** Problems Amazon would reject the order for, checked before anything is sent. */
export function addressProblems(address: Partial<McfAddress>): string[] {
  const problems: string[] = [];
  if (!address.name?.trim()) problems.push("the name");
  if (!address.addressLine1?.trim()) problems.push("the street address");
  if (!address.city?.trim()) problems.push("the city");
  if (!address.postalCode?.trim()) problems.push("the ZIP code");
  if (!address.countryCode) problems.push("the country");
  if (address.countryCode === "US" && !/^[A-Za-z]{2}$/.test(address.stateOrRegion?.trim() ?? "")) problems.push("the two-letter state");
  return problems;
}

export type McfPreview = { fulfillable: boolean; feesUsd: number | null; earliestArrival: string | null; latestArrival: string | null; reasons: string[] };

/** Amazon's three shipping speeds, cheapest first. Sending always uses Standard. */
export const SPEEDS = ["Standard", "Expedited", "Priority"] as const;
export type McfSpeed = (typeof SPEEDS)[number];
/** One speed's answer from a preview. */
export type McfSpeedPreview = McfPreview & { speed: McfSpeed };

type PreviewOption = {
  shippingSpeedCategory?: string;
  isFulfillable?: boolean;
  estimatedFees?: { name?: string; amount?: { value?: string } }[];
  fulfillmentPreviewShipments?: { earliestArrivalDate?: string; latestArrivalDate?: string }[];
  unfulfillablePreviewItems?: { itemUnfulfillableReasons?: string[] }[];
  orderUnfulfillableReasons?: string[];
};
type PreviewResponse = { payload?: { fulfillmentPreviews?: PreviewOption[] } };

/** One preview option in the portal's words: can it ship, fees, arrival window, and Amazon's reasons when not. */
function readPreview(preview: PreviewOption): McfPreview {
  const fees = (preview.estimatedFees ?? []).reduce((sum, fee) => sum + Number(fee.amount?.value ?? 0), 0);
  const shipments = preview.fulfillmentPreviewShipments ?? [];
  return {
    fulfillable: preview.isFulfillable === true,
    feesUsd: preview.estimatedFees ? Math.round(fees * 100) / 100 : null,
    earliestArrival: shipments[0]?.earliestArrivalDate ?? null,
    latestArrival: shipments[shipments.length - 1]?.latestArrivalDate ?? null,
    reasons: [...new Set([...(preview.orderUnfulfillableReasons ?? []), ...(preview.unfulfillablePreviewItems ?? []).flatMap((item) => item.itemUnfulfillableReasons ?? [])])],
  };
}

/** A send always uses Standard, so without a Standard answer the gift cannot be sent (never another speed's answer). */
const NO_STANDARD: McfPreview = { fulfillable: false, feesUsd: null, earliestArrival: null, latestArrival: null, reasons: ["Not fulfillable with Standard shipping (Amazon gave no Standard answer, and a send always uses Standard)"] };

/** What Amazon says it would cost and when it would arrive, before anything is ordered (Standard only). */
export async function previewOrder(brandId: BrandId, address: McfAddress, items: McfItem[]): Promise<McfPreview> {
  const answer = await call<PreviewResponse>(brandId, "POST", `${OUTBOUND}/fulfillmentOrders/preview`, { marketplaceId: MARKETPLACE_US, address, items, shippingSpeedCategories: ["Standard"] });
  const preview = answer.payload?.fulfillmentPreviews?.find((option) => option.shippingSpeedCategory === "Standard");
  return preview ? readPreview(preview) : NO_STANDARD;
}

/**
 * Every speed in one preview call: for Standard, Expedited and Priority, whether Amazon can ship, the fees and
 * the arrival window. A speed Amazon leaves out of its answer is left out here. Places nothing.
 */
export async function previewSpeeds(brandId: BrandId, address: McfAddress, items: McfItem[]): Promise<McfSpeedPreview[]> {
  const answer = await call<PreviewResponse>(brandId, "POST", `${OUTBOUND}/fulfillmentOrders/preview`, { marketplaceId: MARKETPLACE_US, address, items, shippingSpeedCategories: [...SPEEDS] });
  const options = answer.payload?.fulfillmentPreviews ?? [];
  return SPEEDS.flatMap((speed) => {
    const option = options.find((candidate) => candidate.shippingSpeedCategory === speed);
    return option ? [{ speed, ...readPreview(option) }] : [];
  });
}

/**
 * The Standard answer of a speeds preview (what a send uses). No Standard answer means "not fulfillable with
 * Standard": never Expedited's or Priority's answer, because a send always goes Standard.
 */
export function standardPreview(speeds: McfSpeedPreview[]): McfPreview {
  const chosen = speeds.find((option) => option.speed === "Standard");
  if (!chosen) return NO_STANDARD;
  return { fulfillable: chosen.fulfillable, feesUsd: chosen.feesUsd, earliestArrival: chosen.earliestArrival, latestArrival: chosen.latestArrival, reasons: chosen.reasons };
}

/** A Setu gift reference ("CGE-" and the last 10 letters or digits of the gift's id, upper case; see giftReference). */
export const GIFT_REFERENCE = /^CGE-[A-Z0-9]{10}$/;

type CreateOrderInput = { sellerFulfillmentOrderId: string; displayableOrderDate: Date; comment: string; address: McfAddress; items: McfItem[] };

/**
 * Places the order. Amazon answers with an empty body, so the portal's own id
 * is the only key; a lost answer is checked with getOrder before any retry,
 * so a gift is never ordered twice. Only a Setu gift reference is ever sent:
 * the same gift always gives the same reference, so Amazon refuses a second
 * order for it (never ships it twice), and a Shopify-looking or empty id is
 * refused here before anything goes to Amazon. Retried only when Amazon says
 * it is busy (429, not processed); never after a 5xx or a timeout.
 */
export async function createOrder(brandId: BrandId, input: CreateOrderInput): Promise<void> {
  const id = String(input.sellerFulfillmentOrderId ?? "");
  if (!GIFT_REFERENCE.test(id)) {
    throw new McfError(`Not sent to Amazon: "${id.slice(0, 40)}" is not a Setu gift reference (CGE- and 10 letters or digits).`, null, "bad-reference");
  }
  await call(
    brandId,
    "POST",
    `${OUTBOUND}/fulfillmentOrders`,
    {
      marketplaceId: MARKETPLACE_US,
      sellerFulfillmentOrderId: id,
      displayableOrderId: id,
      displayableOrderDate: input.displayableOrderDate.toISOString(),
      // Printed on the packing slip; Amazon's rule: ISO 8859-1, no double spaces, at most 750 characters.
      displayableOrderComment: input.comment.replace(/[^\x20-\xFF]/g, "").replace(/\s{2,}/g, " ").trim().slice(0, 750) || "Thank you!",
      shippingSpeedCategory: "Standard",
      fulfillmentAction: "Ship",
      fulfillmentPolicy: "FillOrKill",
      destinationAddress: input.address,
      items: input.items,
    },
    { retry: "throttled-only" },
  );
}

/** One SKU's FBA stock in the US marketplace. inbound = working + shipped + receiving. */
export type FbaStock = { sellerSku: string; asin: string | null; productName: string | null; fulfillable: number; inbound: number; reserved: number; unfulfillable: number; total: number };

type InventorySummary = {
  asin?: string;
  sellerSku?: string;
  productName?: string;
  totalQuantity?: number;
  inventoryDetails?: {
    fulfillableQuantity?: number;
    inboundWorkingQuantity?: number;
    inboundShippedQuantity?: number;
    inboundReceivingQuantity?: number;
    reservedQuantity?: { totalReservedQuantity?: number };
    unfulfillableQuantity?: { totalUnfulfillableQuantity?: number };
  };
};
type InventoryResponse = { payload?: { inventorySummaries?: InventorySummary[]; pagination?: { nextToken?: string } }; pagination?: { nextToken?: string } };

/** Amazon takes at most 50 SKUs in one inventory call. */
const SKUS_PER_CALL = 50;
const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const uniqueSkus = (skus: string[]) => [...new Set(skus.map((sku) => String(sku ?? "").trim()).filter(Boolean))];

function readStock(summary: InventorySummary): FbaStock {
  const details = summary.inventoryDetails ?? {};
  const fulfillable = count(details.fulfillableQuantity);
  const inbound = count(details.inboundWorkingQuantity) + count(details.inboundShippedQuantity) + count(details.inboundReceivingQuantity);
  const reserved = count(details.reservedQuantity?.totalReservedQuantity);
  const unfulfillable = count(details.unfulfillableQuantity?.totalUnfulfillableQuantity);
  return {
    sellerSku: summary.sellerSku ?? "",
    asin: summary.asin || null,
    productName: summary.productName || null,
    fulfillable,
    inbound,
    reserved,
    unfulfillable,
    total: typeof summary.totalQuantity === "number" ? summary.totalQuantity : fulfillable + inbound + reserved + unfulfillable,
  };
}

/**
 * The seller account's FBA stock (FBA Inventory API v1), for the given SKUs (50 per call) or for every SKU,
 * following Amazon's next pages. Stops after maxPages calls (complete: false then), so it can never run on.
 * Amazon takes the SKUs as one comma-separated list, so a SKU containing a comma cannot be asked about (it
 * would be split into two other SKUs): it is never sent and comes back in unchecked. Read-only.
 */
export async function readFbaInventory(brandId: BrandId, options: { skus?: string[]; maxPages?: number } = {}): Promise<{ items: FbaStock[]; complete: boolean; unchecked: string[] }> {
  const asked = options.skus ? uniqueSkus(options.skus) : null;
  const unchecked = asked ? asked.filter((sku) => sku.includes(",")) : [];
  const wanted = asked ? asked.filter((sku) => !sku.includes(",")) : null;
  if (wanted && wanted.length === 0) return { items: [], complete: true, unchecked };
  const groups: (string[] | null)[] = wanted ? Array.from({ length: Math.ceil(wanted.length / SKUS_PER_CALL) }, (_, index) => wanted.slice(index * SKUS_PER_CALL, (index + 1) * SKUS_PER_CALL)) : [null];
  const maxPages = options.maxPages ?? 20;
  const bySku = new Map<string, FbaStock>();
  let pages = 0;
  for (const group of groups) {
    let nextToken: string | null = null;
    do {
      if (pages >= maxPages) return { items: [...bySku.values()], complete: false, unchecked };
      const query = new URLSearchParams({ details: "true", granularityType: "Marketplace", granularityId: MARKETPLACE_US, marketplaceIds: MARKETPLACE_US });
      if (group) query.set("sellerSkus", group.join(","));
      if (nextToken) query.set("nextToken", nextToken);
      const answer: InventoryResponse = await call<InventoryResponse>(brandId, "GET", `${INVENTORY}?${query}`);
      pages += 1;
      for (const summary of answer.payload?.inventorySummaries ?? []) {
        const stock = readStock(summary);
        if (stock.sellerSku && !bySku.has(stock.sellerSku)) bySku.set(stock.sellerSku, stock);
      }
      nextToken = answer.pagination?.nextToken || answer.payload?.pagination?.nextToken || null;
    } while (nextToken);
  }
  return { items: [...bySku.values()], complete: true, unchecked };
}

/** Why a SKU with a comma is not looked up (see readFbaInventory). */
export const COMMA_SKU = "could not be checked: Amazon's stock lookup cannot take a SKU with a comma";

/** FBA stock per SKU for the brand's seller account (every SKU when none are given), and the SKUs that could not be checked. Read-only. */
export async function fbaInventory(brandId: BrandId, skus?: string[]): Promise<{ items: FbaStock[]; unchecked: string[] }> {
  const { items, unchecked } = await readFbaInventory(brandId, { skus });
  return { items, unchecked };
}

/**
 * Whether a SKU is in this seller account's FBA stock, and how many Amazon can ship now. checked is false
 * when it could not be asked about at all (note says why); found and fulfillable then mean nothing.
 */
export type SkuCheck = { sellerSku: string; checked: boolean; found: boolean; fulfillable: number; asin: string | null; productName: string | null; note: string | null };

/** Checks SKUs before sending: found in this seller account or not, and the stock Amazon can ship. Read-only. */
export async function checkSkus(brandId: BrandId, skus: string[]): Promise<SkuCheck[]> {
  const wanted = uniqueSkus(skus);
  const { items: stock, unchecked } = await fbaInventory(brandId, wanted);
  const notAsked = new Set(unchecked);
  const exact = new Map(stock.map((row) => [row.sellerSku, row]));
  const loose = new Map(stock.map((row) => [row.sellerSku.toLowerCase(), row]));
  return wanted.map((sku) => {
    if (notAsked.has(sku)) return { sellerSku: sku, checked: false, found: false, fulfillable: 0, asin: null, productName: null, note: COMMA_SKU };
    const row = exact.get(sku) ?? loose.get(sku.toLowerCase());
    return row
      ? { sellerSku: sku, checked: true, found: true, fulfillable: row.fulfillable, asin: row.asin, productName: row.productName, note: null }
      : { sellerSku: sku, checked: true, found: false, fulfillable: 0, asin: null, productName: null, note: null };
  });
}

/** One MCF order from Amazon's list. */
export type McfOrderSummary = { id: string; status: string; date: string | null };

type ListResponse = {
  payload?: {
    nextToken?: string;
    fulfillmentOrders?: { sellerFulfillmentOrderId?: string; fulfillmentOrderStatus?: string; receivedDate?: string; displayableOrderDate?: string; statusUpdatedDate?: string }[];
  };
};

/** The seller account's MCF orders since a date, newest first, following at most maxPages pages. Read-only. */
export async function listRecentOrders(brandId: BrandId, since: Date, options: { maxPages?: number } = {}): Promise<McfOrderSummary[]> {
  return (await readRecentOrders(brandId, since, options)).orders;
}

/**
 * Like listRecentOrders, and says whether Amazon had more pages than were read (more: true). Then the list
 * is the newest of what was read, not necessarily the account's newest orders. Read-only.
 */
export async function readRecentOrders(brandId: BrandId, since: Date, options: { maxPages?: number } = {}): Promise<{ orders: McfOrderSummary[]; more: boolean }> {
  const maxPages = options.maxPages ?? 3;
  const orders: McfOrderSummary[] = [];
  let nextToken: string | null = null;
  for (let page = 0; page < maxPages; page++) {
    // Amazon wants only the token on the next pages.
    const query = nextToken ? new URLSearchParams({ nextToken }) : new URLSearchParams({ queryStartDate: since.toISOString() });
    const answer: ListResponse = await call<ListResponse>(brandId, "GET", `${OUTBOUND}/fulfillmentOrders?${query}`);
    for (const order of answer.payload?.fulfillmentOrders ?? []) {
      if (order.sellerFulfillmentOrderId) orders.push({ id: order.sellerFulfillmentOrderId, status: order.fulfillmentOrderStatus ?? "Unknown", date: order.receivedDate ?? order.displayableOrderDate ?? null });
    }
    nextToken = answer.payload?.nextToken || null;
    if (!nextToken) break;
  }
  const newestFirst = orders.sort((a, b) => (b.date ? Date.parse(b.date) : 0) - (a.date ? Date.parse(a.date) : 0));
  return { orders: newestFirst, more: nextToken !== null };
}


export type McfOrder = {
  status: string;
  packages: { packageNumber: number; carrierCode: string | null; trackingNumber: string | null; shippedAt: string | null }[];
};

type OrderResponse = {
  payload?: {
    fulfillmentOrder?: { fulfillmentOrderStatus?: string };
    fulfillmentShipments?: { fulfillmentShipmentStatus?: string; shippingDate?: string; fulfillmentShipmentPackage?: { packageNumber?: number; carrierCode?: string; trackingNumber?: string }[] }[];
  };
};

/** The order as Amazon sees it, or null when Amazon has no such order. */
export async function getOrder(brandId: BrandId, sellerFulfillmentOrderId: string): Promise<McfOrder | null> {
  try {
    const answer = await call<OrderResponse>(brandId, "GET", `${OUTBOUND}/fulfillmentOrders/${encodeURIComponent(sellerFulfillmentOrderId)}`);
    const shipments = answer.payload?.fulfillmentShipments ?? [];
    return {
      status: answer.payload?.fulfillmentOrder?.fulfillmentOrderStatus ?? "Unknown",
      packages: shipments.flatMap((shipment) =>
        (shipment.fulfillmentShipmentPackage ?? []).flatMap((pack) =>
          pack.packageNumber === undefined ? [] : [{ packageNumber: pack.packageNumber, carrierCode: pack.carrierCode ?? null, trackingNumber: pack.trackingNumber ?? null, shippedAt: shipment.fulfillmentShipmentStatus === "SHIPPED" ? (shipment.shippingDate ?? null) : null }],
        ),
      ),
    };
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

/** Where a package is: Amazon's current status (DELIVERED, IN_TRANSIT, UNDELIVERABLE...) and the public tracking page. */
export async function packageTracking(brandId: BrandId, packageNumber: number): Promise<{ currentStatus: string | null; trackingLink: string | null; deliveredAt: string | null }> {
  const answer = await call<{ payload?: { currentStatus?: string; customerTrackingLink?: string; trackingEvents?: { eventCode?: string; eventDate?: string }[] } }>(brandId, "GET", `${OUTBOUND}/tracking?packageNumber=${packageNumber}`);
  const delivered = (answer.payload?.trackingEvents ?? []).find((event) => event.eventCode === "EVENT_301");
  return { currentStatus: answer.payload?.currentStatus ?? null, trackingLink: answer.payload?.customerTrackingLink ?? null, deliveredAt: delivered?.eventDate ?? null };
}

/** Asks Amazon to cancel. Amazon allows it only before picking starts (Received or Planning); otherwise it refuses. */
export async function cancelOrder(brandId: BrandId, sellerFulfillmentOrderId: string): Promise<void> {
  await call(brandId, "PUT", `${OUTBOUND}/fulfillmentOrders/${encodeURIComponent(sellerFulfillmentOrderId)}/cancel`);
}

/** Amazon's order statuses the portal reads as "this will not ship". */
export const STOPPED_STATUSES = new Set(["Unfulfillable", "Invalid", "Cancelled"]);
/** Package statuses that need a person: the parcel is not coming. */
export const PROBLEM_PACKAGE_STATUSES = new Set(["UNDELIVERABLE", "RETURNING", "RETURNED"]);
/** Package statuses worth a note but often followed by a delivery: the gift stays "shipped". */
export const NOTE_PACKAGE_STATUSES = new Set(["DELIVERY_ATTEMPTED", "CUSTOMER_ACTION", "DELAYED"]);
/** Amazon's statuses while an order can still be cancelled. */
export const CANCELLABLE_STATUSES = new Set(["New", "Received", "Planning"]);
