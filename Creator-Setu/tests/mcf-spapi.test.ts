/**
 * Amazon SP-API (9 Dec 2026): bounded retries, the order-id guard, FBA stock, every shipping speed, the
 * order list and the Admin page's read-only connection check. Amazon is replaced by a mocked fetch; every
 * key, token and secret here is made up. Nothing here reaches Amazon.
 *
 *   pnpm test
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import {
  checkSkus,
  clearTokenCache,
  COMMA_SKU,
  createOrder,
  fbaInventory,
  getOrder,
  isOutOfTime,
  listRecentOrders,
  McfError,
  previewOrder,
  previewSpeeds,
  readFbaInventory,
  readRecentOrders,
  RETRY,
  standardPreview,
  withDeadline,
} from "@/lib/mcf";
import { amazonConnectionCheck } from "@/lib/mcf-check";

const LWA = "https://lwa.test/token";
const BASE = "https://spapi.test";
const FAKE = {
  SPAPI_LWA_CLIENT_ID: "amzn1.application-oa2-client.FAKESHAREDID",
  SPAPI_LWA_CLIENT_SECRET: "FAKE-SHARED-SECRET-0000000000",
  SPAPI_REFRESH_TOKEN_RIDHI: "Atzr|FAKE-RIDHI-REFRESH-1111111111",
  SPAPI_REFRESH_TOKEN_COTTON_PRINT_CLUB: "Atzr|FAKE-CPC-REFRESH-2222222222",
};
const ACCESS = "Atza|FAKE-ACCESS-TOKEN-3333333333";
const SPAPI_NAMES = ["SPAPI_LWA_CLIENT_ID", "SPAPI_LWA_CLIENT_SECRET", "SPAPI_LWA_CLIENT_ID_RIDHI", "SPAPI_LWA_CLIENT_SECRET_RIDHI", "SPAPI_LWA_CLIENT_ID_COTTON_PRINT_CLUB", "SPAPI_LWA_CLIENT_SECRET_COTTON_PRINT_CLUB", "SPAPI_REFRESH_TOKEN_RIDHI", "SPAPI_REFRESH_TOKEN_COTTON_PRINT_CLUB", "SPAPI_BASE_URL", "SPAPI_LWA_URL"];

type Seen = { method: string; url: URL; body: string };
/** "hang": Amazon never answers; the request ends only when its time limit aborts it. */
type Answer = Response | Error | "hang" | ((seen: Seen) => Response | Error);
let seen: Seen[] = [];
/** Answers for SP-API calls (not the sign-in), used in order; the last one repeats. */
let answers: Answer[] = [];
let lwaAnswer: (seen: Seen) => Response = () => json(200, { access_token: ACCESS, expires_in: 3600 });

const realFetch = globalThis.fetch;
const savedEnv = Object.fromEntries(SPAPI_NAMES.map((name) => [name, process.env[name]]));
const savedRetry = { ...RETRY };

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}
const timeout = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
const spapiCalls = () => seen.filter((call) => call.url.origin === BASE);

beforeEach(() => {
  for (const name of SPAPI_NAMES) delete process.env[name];
  Object.assign(process.env, FAKE, { SPAPI_BASE_URL: BASE, SPAPI_LWA_URL: LWA });
  RETRY.baseMs = 1;
  clearTokenCache();
  seen = [];
  answers = [];
  lwaAnswer = () => json(200, { access_token: ACCESS, expires_in: 3600 });
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const call = { method: init?.method ?? "GET", url: new URL(String(input)), body: typeof init?.body === "string" ? init.body : "" };
    seen.push(call);
    if (String(input) === LWA) return lwaAnswer(call);
    const next = answers.length > 1 ? answers.shift()! : answers[0];
    const answer = typeof next === "function" ? next(call) : next;
    if (answer === "hang") {
      return new Promise<Response>((_, reject) => {
        const signal = init?.signal;
        if (signal?.aborted) return reject(signal.reason);
        signal?.addEventListener("abort", () => reject(signal.reason));
      });
    }
    if (answer instanceof Error) throw answer;
    // A copy each time: the stored answer can repeat and is never read itself.
    return answer.clone();
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  Object.assign(RETRY, savedRetry);
  for (const name of SPAPI_NAMES) {
    if (savedEnv[name] === undefined) delete process.env[name];
    else process.env[name] = savedEnv[name];
  }
});

const ADDRESS = { name: "Test Person", addressLine1: "1 Test St", addressLine2: null, city: "Austin", stateOrRegion: "TX", postalCode: "78701", countryCode: "US", phone: null };
const ITEMS = [{ sellerSku: "SKU-1", sellerFulfillmentOrderItemId: "CGE-ABCDEFGHIJ-1", quantity: 1 }];
const order = (id: string) => ({ sellerFulfillmentOrderId: id, displayableOrderDate: new Date("2026-12-01T00:00:00Z"), comment: "Thank you", address: ADDRESS, items: ITEMS });
const found = json(200, { payload: { fulfillmentOrder: { fulfillmentOrderStatus: "Complete" }, fulfillmentShipments: [{ fulfillmentShipmentStatus: "SHIPPED", shippingDate: "2026-12-02T00:00:00Z", fulfillmentShipmentPackage: [{ packageNumber: 4, carrierCode: "UPS", trackingNumber: "1ZFAKE" }] }] } });

test("a busy answer (429) is tried again and then succeeds", async () => {
  answers = [json(429, { errors: [{ code: "QuotaExceeded", message: "You exceeded your quota." }] }, { "retry-after": "0" }), found];
  const result = await getOrder("ridhi", "CGE-ABCDEFGHIJ");
  assert.equal(result?.status, "Complete");
  assert.equal(result?.packages[0].trackingNumber, "1ZFAKE");
  assert.equal(spapiCalls().length, 2);
});

test("server trouble (503) three times gives up with Amazon's message, never a 4th try", async () => {
  answers = [json(503, { errors: [{ code: "ServiceUnavailable", message: "Try again later." }] })];
  await assert.rejects(getOrder("ridhi", "CGE-ABCDEFGHIJ"), (error: unknown) => error instanceof McfError && error.status === 503 && /Try again later/.test(error.message));
  assert.equal(spapiCalls().length, 3);
});

test("a dropped connection is tried again; three in a row says Amazon could not be reached", async () => {
  answers = [new TypeError("fetch failed")];
  await assert.rejects(previewSpeeds("ridhi", ADDRESS, ITEMS), (error: unknown) => error instanceof McfError && error.code === "network" && /could not be reached/.test(error.message));
  assert.equal(spapiCalls().length, 3);
});

test("placing an order is NOT tried again after a 500 or a timeout (Amazon may have it), but is after a 429", async () => {
  answers = [json(500, { errors: [{ code: "InternalFailure", message: "We encountered an internal error." }] }), json(200, {})];
  await assert.rejects(createOrder("ridhi", order("CGE-ABCDEFGHIJ")), (error: unknown) => error instanceof McfError && error.status === 500);
  assert.equal(spapiCalls().filter((call) => call.method === "POST").length, 1, "one POST after a 500");

  seen = [];
  answers = [timeout(), json(200, {})];
  await assert.rejects(createOrder("ridhi", order("CGE-ABCDEFGHIJ")), (error: unknown) => error instanceof McfError && error.code === "timeout");
  assert.equal(spapiCalls().filter((call) => call.method === "POST").length, 1, "one POST after a timeout");

  seen = [];
  answers = [json(429, { errors: [{ code: "QuotaExceeded", message: "Throttled." }] }), json(200, {})];
  await createOrder("ridhi", order("CGE-ABCDEFGHIJ"));
  const posts = spapiCalls().filter((call) => call.method === "POST");
  assert.equal(posts.length, 2, "tried again after a 429: Amazon did not process it");
  assert.equal(posts[0].url.pathname, "/fba/outbound/2020-07-01/fulfillmentOrders");
  assert.equal(JSON.parse(posts[1].body).sellerFulfillmentOrderId, "CGE-ABCDEFGHIJ");
});

test("a refusal (400) is never tried again and Amazon's message is kept", async () => {
  answers = [json(400, { errors: [{ code: "InvalidInput", message: "Invalid postal code." }] })];
  await assert.rejects(previewSpeeds("ridhi", ADDRESS, ITEMS), (error: unknown) => error instanceof McfError && error.status === 400 && error.message === "Invalid postal code." && error.code === "InvalidInput");
  assert.equal(spapiCalls().length, 1);
  seen = [];
  await assert.rejects(createOrder("ridhi", order("CGE-ABCDEFGHIJ")), (error: unknown) => error instanceof McfError && error.message === "Invalid postal code.");
  assert.equal(spapiCalls().length, 1);
});

test("no request is started once the time limit is spent", async () => {
  answers = [found];
  await assert.rejects(
    withDeadline(RETRY.minAttemptMs - 1, () => getOrder("ridhi", "CGE-ABCDEFGHIJ")),
    (error: unknown) => error instanceof McfError && error.code === "deadline",
  );
  assert.equal(seen.length, 0);
});

test("an order is not placed with less than RETRY.minOrderMs left, but a read still runs", async () => {
  assert.ok(RETRY.minOrderMs > RETRY.minAttemptMs);
  answers = [json(200, {})];
  await assert.rejects(
    withDeadline(RETRY.minOrderMs - 500, () => createOrder("ridhi", order("CGE-ABCDEFGHIJ"))),
    (error: unknown) => error instanceof McfError && error.code === "deadline",
  );
  assert.equal(spapiCalls().length, 0, "no order sent: the answer could be cut off after Amazon took it");

  answers = [found];
  const result = await withDeadline(RETRY.minOrderMs - 500, () => getOrder("ridhi", "CGE-ABCDEFGHIJ"));
  assert.equal(result?.status, "Complete");
});

test("only a Setu gift reference is ever sent as the order id", async () => {
  answers = [json(200, {})];
  for (const id of ["#1001", "1234567890", "", "SHOP-123", "SHOP-CGE12AB34CD", "cge-abcdefghij", "CGE-ABCDEFGHI", "CGE-ABCDEFGHIJK"]) {
    await assert.rejects(createOrder("ridhi", order(id)), (error: unknown) => error instanceof McfError && error.code === "bad-reference" && /Not sent to Amazon/.test(error.message), id);
  }
  assert.equal(seen.length, 0, "nothing reached Amazon, not even the sign-in");
  await createOrder("ridhi", order("CGE-ABCDEFGHIJ"));
  assert.equal(spapiCalls().length, 1);
});

test("FBA stock: 50 SKUs per call, Amazon's next pages followed, quantities added up", async () => {
  const skus = Array.from({ length: 120 }, (_, index) => `SKU-${index + 1}`);
  const summary = (sku: string) => ({ asin: `B0${sku}`, sellerSku: sku, productName: `Product ${sku}`, totalQuantity: 20, inventoryDetails: { fulfillableQuantity: 10, inboundWorkingQuantity: 1, inboundShippedQuantity: 2, inboundReceivingQuantity: 3, reservedQuantity: { totalReservedQuantity: 3 }, unfulfillableQuantity: { totalUnfulfillableQuantity: 1 } } });
  answers = [
    (call) => {
      const asked = (call.url.searchParams.get("sellerSkus") ?? "").split(",");
      // The first group comes back in two pages.
      if (asked[0] === "SKU-1" && !call.url.searchParams.get("nextToken")) return json(200, { payload: { inventorySummaries: asked.slice(0, 25).map(summary) }, pagination: { nextToken: "page-2" } });
      if (asked[0] === "SKU-1") return json(200, { payload: { inventorySummaries: asked.slice(25).map(summary) } });
      return json(200, { payload: { inventorySummaries: asked.filter((sku) => sku !== "SKU-120").map(summary) } });
    },
  ];
  const { items, complete } = await readFbaInventory("ridhi", { skus: [...skus, "SKU-1", " "] });
  const calls = spapiCalls();
  assert.equal(calls.length, 4, "3 groups (50, 50, 20) and one next page");
  for (const call of calls) {
    assert.equal(call.url.pathname, "/fba/inventory/v1/summaries");
    assert.deepEqual([call.url.searchParams.get("details"), call.url.searchParams.get("granularityType"), call.url.searchParams.get("granularityId"), call.url.searchParams.get("marketplaceIds")], ["true", "Marketplace", "ATVPDKIKX0DER", "ATVPDKIKX0DER"]);
    assert.ok((call.url.searchParams.get("sellerSkus") ?? "").split(",").length <= 50);
  }
  assert.equal(calls[1].url.searchParams.get("nextToken"), "page-2");
  assert.equal(complete, true);
  assert.equal(items.length, 119);
  assert.deepEqual(items[0], { sellerSku: "SKU-1", asin: "B0SKU-1", productName: "Product SKU-1", fulfillable: 10, inbound: 6, reserved: 3, unfulfillable: 1, total: 20 });

  // Checking SKUs before a send: found or not, with what Amazon can ship.
  seen = [];
  const checked = await checkSkus("ridhi", ["SKU-119", "SKU-120"]);
  assert.deepEqual(checked, [
    { sellerSku: "SKU-119", checked: true, found: true, fulfillable: 10, asin: "B0SKU-119", productName: "Product SKU-119", note: null },
    { sellerSku: "SKU-120", checked: true, found: false, fulfillable: 0, asin: null, productName: null, note: null },
  ]);
});

test("FBA stock without SKUs stops after maxPages and says it is not complete", async () => {
  answers = [json(200, { payload: { inventorySummaries: [{ sellerSku: `X-${Math.random()}` }] }, pagination: { nextToken: "more" } })];
  const { items, complete } = await readFbaInventory("cotton-print-club", { maxPages: 2 });
  assert.equal(spapiCalls().length, 2);
  assert.equal(complete, false);
  assert.equal(items.length, 1, "the same answer twice is one SKU");
  assert.equal(spapiCalls()[0].url.searchParams.get("sellerSkus"), null);
});

test("every speed in one preview: fees, arrival and reasons per speed; Standard is what a send uses", async () => {
  answers = [
    json(200, {
      payload: {
        fulfillmentPreviews: [
          { shippingSpeedCategory: "Priority", isFulfillable: false, orderUnfulfillableReasons: ["NoServiceForAddress"] },
          { shippingSpeedCategory: "Standard", isFulfillable: true, estimatedFees: [{ amount: { value: "5.10" } }, { amount: { value: "0.40" } }], fulfillmentPreviewShipments: [{ earliestArrivalDate: "2026-12-12T00:00:00Z", latestArrivalDate: "2026-12-14T00:00:00Z" }] },
          { shippingSpeedCategory: "Expedited", isFulfillable: true, estimatedFees: [{ amount: { value: "9.99" } }], fulfillmentPreviewShipments: [{ earliestArrivalDate: "2026-12-11T00:00:00Z", latestArrivalDate: "2026-12-12T00:00:00Z" }], unfulfillablePreviewItems: [] },
        ],
      },
    }),
  ];
  const speeds = await previewSpeeds("ridhi", ADDRESS, ITEMS);
  assert.deepEqual(JSON.parse(spapiCalls()[0].body).shippingSpeedCategories, ["Standard", "Expedited", "Priority"]);
  assert.deepEqual(speeds, [
    { speed: "Standard", fulfillable: true, feesUsd: 5.5, earliestArrival: "2026-12-12T00:00:00Z", latestArrival: "2026-12-14T00:00:00Z", reasons: [] },
    { speed: "Expedited", fulfillable: true, feesUsd: 9.99, earliestArrival: "2026-12-11T00:00:00Z", latestArrival: "2026-12-12T00:00:00Z", reasons: [] },
    { speed: "Priority", fulfillable: false, feesUsd: null, earliestArrival: null, latestArrival: null, reasons: ["NoServiceForAddress"] },
  ]);
  assert.deepEqual(standardPreview(speeds), { fulfillable: true, feesUsd: 5.5, earliestArrival: "2026-12-12T00:00:00Z", latestArrival: "2026-12-14T00:00:00Z", reasons: [] });
  assert.equal(standardPreview([]).fulfillable, false);
});

test("the shared app pair signs in for every seller account when an account has no pair of its own; MWC uses CPC's token", async () => {
  answers = [json(404, { errors: [{ code: "NotFound", message: "Requested order not found." }] })];
  assert.equal(await getOrder("ridhi", "CGE-ABCDEFGHIJ"), null);
  assert.equal(await getOrder("my-whimsical-corner", "CGE-ABCDEFGHIJ"), null);
  const signIns = seen.filter((call) => call.url.href === LWA).map((call) => Object.fromEntries(new URLSearchParams(call.body)));
  assert.deepEqual(signIns, [
    { grant_type: "refresh_token", refresh_token: FAKE.SPAPI_REFRESH_TOKEN_RIDHI, client_id: FAKE.SPAPI_LWA_CLIENT_ID, client_secret: FAKE.SPAPI_LWA_CLIENT_SECRET },
    { grant_type: "refresh_token", refresh_token: FAKE.SPAPI_REFRESH_TOKEN_COTTON_PRINT_CLUB, client_id: FAKE.SPAPI_LWA_CLIENT_ID, client_secret: FAKE.SPAPI_LWA_CLIENT_SECRET },
  ]);
  for (const call of spapiCalls()) assert.equal(call.method, "GET");
});

test("the sign-in is tried again when Amazon is busy, and a refused sign-in is not", async () => {
  let tries = 0;
  lwaAnswer = () => (++tries === 1 ? json(503, {}) : json(200, { access_token: ACCESS, expires_in: 3600 }));
  answers = [found];
  await getOrder("ridhi", "CGE-ABCDEFGHIJ");
  assert.equal(tries, 2);
  clearTokenCache();
  tries = 0;
  lwaAnswer = () => (++tries, json(400, { error: "invalid_grant", error_description: "The request has an invalid grant parameter" }));
  await assert.rejects(getOrder("ridhi", "CGE-ABCDEFGHIJ"), (error: unknown) => error instanceof McfError && error.code === "lwa");
  assert.equal(tries, 1);
});

test("no key, token or secret ever appears in an error message, even when Amazon echoes it back", async () => {
  const secrets = [...Object.values(FAKE), ACCESS];
  lwaAnswer = (call) => json(400, { error_description: `bad grant ${call.body} secret=${FAKE.SPAPI_LWA_CLIENT_SECRET}` });
  const refused = await getOrder("ridhi", "CGE-ABCDEFGHIJ").catch((error: unknown) => error as McfError);
  assert.ok(refused instanceof McfError && refused.code === "lwa");
  // The sign-in body is URL-encoded, so check the encoded forms too.
  for (const secret of secrets) for (const form of [secret, encodeURIComponent(secret)]) assert.ok(!refused.message.includes(form), `leaked ${form.slice(0, 8)}...`);

  lwaAnswer = () => json(200, { access_token: ACCESS, expires_in: 3600 });
  answers = [json(403, { errors: [{ code: "Unauthorized", message: `Access denied for token ${ACCESS} and ${FAKE.SPAPI_REFRESH_TOKEN_COTTON_PRINT_CLUB}` }] })];
  const denied = await getOrder("cotton-print-club", "CGE-ABCDEFGHIJ").catch((error: unknown) => error as McfError);
  assert.ok(denied instanceof McfError && denied.status === 403);
  for (const secret of secrets) assert.ok(!denied.message.includes(secret), `leaked ${secret.slice(0, 8)}...`);
  assert.match(denied.message, /\[hidden\]/);
});

test("the order list follows Amazon's next page up to a cap and comes back newest first", async () => {
  answers = [
    (call) =>
      call.url.searchParams.get("nextToken")
        ? json(200, { payload: { nextToken: "again", fulfillmentOrders: [{ sellerFulfillmentOrderId: "CGE-OLD0000001", fulfillmentOrderStatus: "Complete", receivedDate: "2026-11-20T00:00:00Z" }] } })
        : json(200, { payload: { nextToken: "p2", fulfillmentOrders: [{ sellerFulfillmentOrderId: "CGE-NEW0000001", fulfillmentOrderStatus: "Processing", receivedDate: "2026-12-08T00:00:00Z" }, { fulfillmentOrderStatus: "Complete" }] } }),
  ];
  const since = new Date("2026-11-09T00:00:00Z");
  const orders = await listRecentOrders("ridhi", since, { maxPages: 2 });
  const calls = spapiCalls();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url.pathname, "/fba/outbound/2020-07-01/fulfillmentOrders");
  assert.equal(calls[0].url.searchParams.get("queryStartDate"), since.toISOString());
  assert.deepEqual([calls[1].url.searchParams.get("nextToken"), calls[1].url.searchParams.get("queryStartDate")], ["p2", null]);
  assert.deepEqual(orders, [
    { id: "CGE-NEW0000001", status: "Processing", date: "2026-12-08T00:00:00Z" },
    { id: "CGE-OLD0000001", status: "Complete", date: "2026-11-20T00:00:00Z" },
  ]);
});

test("the Admin connection check only reads: no POST or PUT except the sign-in, no secret in its answer", async () => {
  answers = [
    (call) => {
      const path = call.url.pathname;
      if (path === "/fba/inventory/v1/summaries") return json(200, { payload: { inventorySummaries: Array.from({ length: 12 }, (_, index) => ({ sellerSku: `S-${index}`, productName: `P ${index}`, inventoryDetails: { fulfillableQuantity: index } })) } });
      if (path === "/fba/outbound/2020-07-01/fulfillmentOrders") return json(200, { payload: { fulfillmentOrders: Array.from({ length: 7 }, (_, index) => ({ sellerFulfillmentOrderId: `CGE-ORDER0000${index}`, fulfillmentOrderStatus: "Complete", receivedDate: `2026-12-0${index + 1}T00:00:00Z` })) } });
      if (path.startsWith("/fba/outbound/2020-07-01/fulfillmentOrders/")) return found;
      return json(404, { errors: [{ code: "NotFound", message: "unknown path" }] });
    },
  ];
  const results = await amazonConnectionCheck(new Date("2026-12-09T00:00:00Z"));
  for (const call of seen) if (call.method !== "GET") assert.equal(call.url.href, LWA, `${call.method} ${call.url.pathname} is not allowed in a check`);
  assert.deepEqual(results.map((account) => account.account), ["ridhi", "cotton-print-club"]);
  const cpc = results[1];
  assert.deepEqual(cpc.brands, ["Cotton Print Club", "My Whimsical Corner"]);
  assert.equal(cpc.sharedPair, true);
  assert.deepEqual(cpc.settings.filter((setting) => setting.set).map((setting) => setting.name), ["SPAPI_LWA_CLIENT_ID", "SPAPI_LWA_CLIENT_SECRET", "SPAPI_REFRESH_TOKEN_COTTON_PRINT_CLUB", "SPAPI_BASE_URL"]);
  assert.ok(cpc.signIn.ok);
  assert.ok(cpc.stock?.ok && cpc.stock.count === 12 && cpc.stock.first.length === 10);
  assert.ok(cpc.orders?.ok && cpc.orders.recent.length === 5);
  if (cpc.orders?.ok) {
    assert.equal(cpc.orders.recent[0].id, "CGE-ORDER00006", "newest first");
    assert.deepEqual(cpc.orders.newest, { id: "CGE-ORDER00006", status: "Complete", carrier: "UPS", trackingNumber: "1ZFAKE" });
  }
  const text = JSON.stringify(results);
  for (const secret of [...Object.values(FAKE), ACCESS]) assert.ok(!text.includes(secret));

  // A refused sign-in shows Amazon's words and asks nothing more.
  clearTokenCache();
  seen = [];
  lwaAnswer = () => json(401, { error_description: "Client authentication failed" });
  const refused = await amazonConnectionCheck();
  assert.ok(refused.every((account) => !account.signIn.ok && /Client authentication failed/.test(account.signIn.error) && account.stock === null));
  assert.equal(spapiCalls().length, 0);
});

test("review 1: no Standard answer means not fulfillable with Standard, never another speed's answer", async () => {
  const expeditedOnly = [
    { speed: "Expedited" as const, fulfillable: true, feesUsd: 9.99, earliestArrival: "2026-12-11T00:00:00Z", latestArrival: "2026-12-12T00:00:00Z", reasons: [] },
    { speed: "Priority" as const, fulfillable: true, feesUsd: 19.99, earliestArrival: "2026-12-10T00:00:00Z", latestArrival: "2026-12-10T00:00:00Z", reasons: [] },
  ];
  const chosen = standardPreview(expeditedOnly);
  assert.equal(chosen.fulfillable, false, "a send uses Standard, so Expedited's yes does not allow it");
  assert.equal(chosen.feesUsd, null);
  assert.match(chosen.reasons.join(" "), /Not fulfillable with Standard/);

  // The Standard-only preview does the same when Amazon's answer has no Standard option.
  answers = [json(200, { payload: { fulfillmentPreviews: [{ shippingSpeedCategory: "Expedited", isFulfillable: true, estimatedFees: [{ amount: { value: "9.99" } }] }] } })];
  const preview = await previewOrder("ridhi", ADDRESS, ITEMS);
  assert.equal(preview.fulfillable, false);
  assert.match(preview.reasons.join(" "), /Not fulfillable with Standard/);
});

test("review 2: a request cut off by the shared deadline is out of time; Amazon's own slowness or refusal is not", async () => {
  answers = ["hang"];
  const cut = await withDeadline(RETRY.minAttemptMs + 200, () => getOrder("ridhi", "CGE-ABCDEFGHIJ")).catch((error: unknown) => error);
  assert.ok(cut instanceof McfError && cut.code === "timeout" && cut.cutByDeadline, "cut by the deadline");
  assert.equal(isOutOfTime(cut), true);
  assert.equal(isOutOfTime(new McfError("x", null, "deadline")), true);

  // A try's own limit (not the deadline) ran out three times: a real "Amazon is too slow", written on the gift.
  RETRY.attemptMs = 50;
  seen = [];
  const slow = await getOrder("ridhi", "CGE-ABCDEFGHIJ").catch((error: unknown) => error);
  assert.ok(slow instanceof McfError && slow.code === "timeout" && !slow.cutByDeadline);
  assert.equal(isOutOfTime(slow), false);
  assert.equal(spapiCalls().length, 3);
  // A refusal is never "out of time".
  answers = [json(503, { errors: [{ code: "ServiceUnavailable", message: "Try again later." }] })];
  const refused = await getOrder("ridhi", "CGE-ABCDEFGHIJ").catch((error: unknown) => error);
  assert.ok(refused instanceof McfError && refused.status === 503);
  assert.equal(isOutOfTime(refused), false);
});

test("review 3: a nested withDeadline narrows an outer deadline and never extends it", async () => {
  answers = [found];
  // Outer limit too short to ask, inner one long: the outer (earlier) one wins, nothing is sent.
  await assert.rejects(
    withDeadline(RETRY.minAttemptMs - 1, () => withDeadline(60_000, () => getOrder("ridhi", "CGE-ABCDEFGHIJ"))),
    (error: unknown) => error instanceof McfError && error.code === "deadline",
  );
  assert.equal(seen.length, 0);
  // Outer long, inner too short: the inner (earlier) one wins.
  await assert.rejects(
    withDeadline(60_000, () => withDeadline(RETRY.minAttemptMs - 1, () => getOrder("ridhi", "CGE-ABCDEFGHIJ"))),
    (error: unknown) => error instanceof McfError && error.code === "deadline",
  );
  assert.equal(seen.length, 0);
  // Both long enough: it runs.
  assert.equal((await withDeadline(60_000, () => withDeadline(30_000, () => getOrder("ridhi", "CGE-ABCDEFGHIJ"))))?.status, "Complete");
});

test("review 5: a SKU with a comma is never sent in the sellerSkus list; it comes back as could not be checked", async () => {
  answers = [(call) => json(200, { payload: { inventorySummaries: (call.url.searchParams.get("sellerSkus") ?? "").split(",").map((sku) => ({ sellerSku: sku, inventoryDetails: { fulfillableQuantity: 4 } })) } })];
  const checked = await checkSkus("ridhi", ["PLAIN-1", "RUG,BLUE", "RUG"]);
  const asked = spapiCalls().map((call) => call.url.searchParams.get("sellerSkus"));
  assert.deepEqual(asked, ["PLAIN-1,RUG"], "the comma SKU is not split into RUG and BLUE");
  assert.deepEqual(checked, [
    { sellerSku: "PLAIN-1", checked: true, found: true, fulfillable: 4, asin: null, productName: null, note: null },
    { sellerSku: "RUG,BLUE", checked: false, found: false, fulfillable: 0, asin: null, productName: null, note: COMMA_SKU },
    { sellerSku: "RUG", checked: true, found: true, fulfillable: 4, asin: null, productName: null, note: null },
  ]);
  // Only comma SKUs: nothing is asked at all.
  seen = [];
  assert.deepEqual(await fbaInventory("ridhi", ["A,B"]), { items: [], unchecked: ["A,B"] });
  assert.equal(seen.length, 0);
});

test("review 6: an account without its keys shows not set up and asks Amazon nothing", async () => {
  delete process.env.SPAPI_REFRESH_TOKEN_RIDHI;
  delete process.env.SPAPI_REFRESH_TOKEN_COTTON_PRINT_CLUB;
  const results = await amazonConnectionCheck();
  assert.equal(seen.length, 0, "no sign-in and no SP-API request");
  for (const account of results) {
    assert.equal(account.configured, false);
    assert.ok(!account.signIn.ok && /Not set up/.test(account.signIn.error));
    assert.equal(account.stock, null);
    assert.equal(account.orders, null);
  }
  assert.deepEqual(results[0].settings.find((setting) => setting.name === "SPAPI_REFRESH_TOKEN_RIDHI"), { name: "SPAPI_REFRESH_TOKEN_RIDHI", set: false });
});

test("review 6: most recent orders are sorted newest first and marked first-page-only when Amazon has more pages", async () => {
  const unsorted = [
    { sellerFulfillmentOrderId: "CGE-MIDDLE0001", fulfillmentOrderStatus: "Complete", receivedDate: "2026-12-03T00:00:00Z" },
    { sellerFulfillmentOrderId: "CGE-NEWEST0001", fulfillmentOrderStatus: "Processing", receivedDate: "2026-12-08T00:00:00Z" },
    { sellerFulfillmentOrderId: "CGE-OLDEST0001", fulfillmentOrderStatus: "Complete", receivedDate: "2026-11-20T00:00:00Z" },
  ];
  answers = [
    (call) => {
      if (call.url.pathname === "/fba/outbound/2020-07-01/fulfillmentOrders") return json(200, { payload: { nextToken: "more", fulfillmentOrders: unsorted } });
      if (call.url.pathname.startsWith("/fba/outbound/2020-07-01/fulfillmentOrders/")) return found;
      return json(200, { payload: { inventorySummaries: [] } });
    },
  ];
  const read = await readRecentOrders("ridhi", new Date("2026-11-09T00:00:00Z"), { maxPages: 1 });
  assert.equal(read.more, true);
  assert.deepEqual(read.orders.map((order) => order.id), ["CGE-NEWEST0001", "CGE-MIDDLE0001", "CGE-OLDEST0001"]);

  const [ridhi] = await amazonConnectionCheck(new Date("2026-12-09T00:00:00Z"));
  assert.ok(ridhi.orders?.ok);
  if (ridhi.orders?.ok) {
    assert.equal(ridhi.orders.firstPageOnly, true);
    assert.deepEqual(ridhi.orders.recent.map((order) => order.id), ["CGE-NEWEST0001", "CGE-MIDDLE0001", "CGE-OLDEST0001"]);
    assert.equal(ridhi.orders.newest?.id, "CGE-NEWEST0001");
  }
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync("src/components/amazon-connection-check.tsx", "utf8"), /latest on the first page Amazon returned/);

  // One page only: not marked.
  answers = [json(200, { payload: { fulfillmentOrders: unsorted } })];
  assert.equal((await readRecentOrders("ridhi", new Date("2026-11-09T00:00:00Z"), { maxPages: 1 })).more, false);
});

test("review 7: the Admin check always signs in afresh, even with a token cached", async () => {
  answers = [found];
  await getOrder("ridhi", "CGE-ABCDEFGHIJ");
  await getOrder("cotton-print-club", "CGE-ABCDEFGHIJ");
  const signIns = () => seen.filter((call) => call.url.href === LWA).length;
  assert.equal(signIns(), 2, "both tokens cached");
  answers = [json(200, { payload: {} })];
  await amazonConnectionCheck();
  assert.equal(signIns(), 4, "one fresh sign-in per seller account");
  // Keys that stopped working are caught even though a token was cached a moment ago.
  lwaAnswer = () => json(400, { error: "invalid_grant", error_description: "The refresh token is revoked" });
  const refused = await amazonConnectionCheck();
  assert.ok(refused.every((account) => !account.signIn.ok && /revoked/.test(account.signIn.error)));
});

test("source: USER_AGENT is neutral, the check never imports createOrder or cancelOrder", async () => {
  const { readFileSync } = await import("node:fs");
  const mcf = readFileSync("src/lib/mcf.ts", "utf8");
  assert.ok(!/Platform=Netlify/.test(mcf));
  assert.match(mcf, /USER_AGENT = "CreatorSetu\/1\.0 \(Language=TypeScript\)"/);
  const check = readFileSync("src/lib/mcf-check.ts", "utf8");
  assert.ok(!/createOrder|cancelOrder/.test(check));
  const action = readFileSync("src/actions/amazon-check.ts", "utf8");
  assert.match(action, /await requireAdmin\(\)/);
});
