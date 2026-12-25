/* R-one's backend as ONE ordinary Node process: on this PC for testing, or on a plain server (DigitalOcean).
 * Same routes, jobs and rules as the Google version (index.ts); only the wiring differs:
 *
 *   web server   lib/http-server.ts  (Google: onRequest)
 *   timers       setInterval          (Google: Cloud Scheduler)
 *   queue        lib/local-queue.ts   (Google: Cloud Tasks)
 *   sign-in      lib/firebase-token.ts (Google: firebase-admin)
 *
 * Settings come from the environment, the same names as everywhere else (lib/env.ts). On this PC they sit in
 * R-one/backend/.env, which git never takes (see .env.example). Start:  npm run local   (or: node --env-file=.env src/standalone.ts)
 *
 * Safe by default: listens on this computer only (HOST 127.0.0.1), and every Amazon dataset stays owned by Apps
 * Script until a switch in backend.controls says otherwise, so nothing is fetched from Amazon. */

/* INDIA TIME (3 Dec): the ERP page's own code, run here for the screen reads, counts days from "YYYY-MM-DDT00:00:00" read as
 * local time, as a browser in India does. On a server in UTC that midnight is 5½ h off and a few lots' "days late / stuck"
 * came out one apart (PPC compare: 2 of 1,368). Node takes a TZ set before the first date is worked out. */
process.env.TZ = process.env.TZ || 'Asia/Kolkata';

import { processEnv, SUPABASE_URL } from './lib/env.ts';
import { Db } from './lib/db.ts';
import { pgFromEnv } from './lib/pg.ts';
import { ListsByKey } from './lib/lists-by-key.ts';
import { AmazonGateway } from './lib/gateway.ts';
import { DbLimiter } from './lib/limiter.ts';
import { loadControls } from './lib/controls.ts';
import { OldWay, withOldWay } from './lib/old-way.ts';
import { runTask, type Task } from './lib/tasks.ts';
import { PgQueue } from './lib/pg-queue.ts';
import { LocalQueue, startTimers, type StopResult } from './lib/local-queue.ts';
import { startServer } from './lib/http-server.ts';
import { verifyFirebaseIdToken, parseAllowDomains } from './lib/firebase-token.ts';
import { ROUTES } from './routes/index.ts';
import { rulesFromDb } from './erp/door.ts';
import { accessModeOf } from './erp/access-gate.ts';
import { guardedRead } from './erp/reads/guard.ts';
import { PayoutsService, payoutsPaths } from './erp/reads/payouts.ts';
import { PayoutListsService, payoutListsPaths } from './erp/reads/payout-lists.ts';
import { RfdCoverService, rfdCoverPaths } from './erp/reads/rfd-cover.ts';
import { rfdCoverProviders, rfdFeedPaths } from './erp/reads/rfd-cover-feed.ts';
import { ScreenListsService } from './erp/reads/screen-lists.ts';
import { PrinterAllocationService, printerAllocationPaths } from './erp/reads/printer-allocation.ts';
import { PrinterGroupsService, printerAllocationGroupPaths } from './erp/reads/printer-allocation-groups.ts';
import { AccDeskService, accDeskPaths } from './erp/reads/acc-desk.ts';
import { StoreShelfService, storeShelfPaths } from './erp/reads/store-shelf.ts';
import { CustomerOrdersService, customerOrdersPaths } from './erp/reads/customer-orders.ts';
import { CuttingIssueService, cuttingIssuePaths } from './erp/reads/cutting-issue.ts';
import { MastersUsageService, mastersUsagePaths } from './erp/reads/masters-usage.ts';
import { ClothPerPieceService, clothPerPiecePaths } from './erp/reads/cloth-per-piece.ts';
import { AttendanceService, attendancePaths } from './erp/reads/attendance.ts';
import { ProductionAnalysisService, productionAnalysisPaths } from './erp/reads/production-analysis.ts';
import { KarigarAnalysisService, karigarAnalysisPaths } from './erp/reads/karigar-analysis.ts';
import { ReportsWeeklyService, reportsWeeklyPaths } from './erp/reads/reports-weekly.ts';
import { FbaDispatchService, fbaDispatchPaths } from './erp/reads/fba-dispatch.ts';
import { VendorOrdersService, vendorOrdersPaths } from './erp/reads/vendor-orders.ts';
import { VendorOrderRequestsService, vendorOrderRequestsPaths } from './erp/reads/vendor-order-requests.ts';
import { VendorDeliveriesService, vendorDeliveriesPaths } from './erp/reads/vendor-deliveries.ts';
import { VendorPayService, vendorPayPaths } from './erp/reads/vendor-pay.ts';
import { VendorPortalService, vendorPortalPaths } from './erp/reads/vendor-portal.ts';
import { IndiaProjectionService, indiaProjectionPaths } from './erp/reads/india-projection.ts';
import { ReplenishmentService, replenishmentPaths } from './erp/reads/replenishment.ts';
import { replFeedProvider } from './erp/reads/repl-feed.ts';
import { SAVE_ROUTES } from './saves/index.ts';
import { JOBS } from './jobs/index.ts';
import { TIMERS } from './jobs/timers.ts';
import { makeOrderAlertsJob, alertsMode as alertsModeOf } from './jobs/order-alerts-job.ts';
import { livePageSource, livePageHttpSource } from './erp/deployed-page.ts';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { RegistersCache } from './erp/registers-cache.ts';
import { SOURCES, CONSOLE_SOURCES } from './erp/order-alerts.ts';
import { OrderLinesService } from './erp/order-lines.ts';
import { JobWorkPage, jobWorkPageSources } from './erp/job-work-page.ts';
import { FgEntryPage } from './erp/fg-entry-page.ts';
import { FbaListPage } from './erp/fba-list-page.ts';
import { FlowReadService, flowSources } from './erp/reads/flow.ts';
import { PpcBoardService, ppcSources } from './erp/reads/ppc.ts';
import { FinishedGoodsService, finishedGoodsSources } from './erp/reads/finished-goods.ts';
import { QualityControlService, qualityControlPaths } from './erp/reads/quality-control.ts';
import { SalesOrdersService, salesOrdersSources } from './erp/reads/sales-orders.ts';
import { ReserveService, reserveSources } from './erp/reads/reserve.ts';
import { makeAlerter, makeDbWatch, alertsOn, alertJobFailed, isHealthy } from './lib/alerts.ts';
import { shutdown, shutdownMs, onStopSignals, makeStartGate, RunningTasks, type StoppableServer } from './lib/shutdown.ts';
import { SupabaseDocSink, SupabaseDocSource } from './lib/doc-sink.ts';
import { makeShopifyCacheJob, cacheMode } from './jobs/shopify-cache-job.ts';
import { makeShopifySkuSalesJob, skuMode, SKU_COLL } from './jobs/shopify-sku-sales.ts';
import { SupabaseInventoryStore } from './lib/inventory-store.ts';
import { makeInventoryAgeRoute, storeParentSource } from './routes/inventory-age.ts';
import { makeMcfRoutes } from './routes/mcf.ts';
import { makeInvOrdersJob, invOrdersMode, histTasks, HIST_TIMER_SCHEDULE } from './jobs/inv-orders.ts';
import { makeInvShipmentsJob, invMode } from './jobs/inv-shipments.ts';
import { makeInvCatalogJob, catMode } from './jobs/inv-catalog.ts';
import { makeInvStockJob, invStockMode } from './jobs/inv-stock.ts';
import { SHIPMENTS_SCHEDULE, STOCK_SCHEDULE } from './jobs/inv-times.ts';
import { DryStock } from './jobs/dry-stock.ts';
import { replSnapMode } from './jobs/repl-snap-job.ts';
import { META_COLL, DAYS_COLL } from './jobs/shopify-cache-rules.ts';
import { wireInventoryPieces } from './jobs/inventory-wiring.ts';
import { withJobDefaults } from './lib/job-defaults.ts';
import { withErpDefaults } from './lib/erp-defaults.ts';
import { Copies } from './lib/copies.ts';
import { ReadLane } from './lib/read-lane.ts';

/* The job switches default to 'dry' when left empty (stock and repl-snap too, since 21 Dec), and catalog, orders and shipments to 'write'
   (lib/job-defaults.ts); JOBS_DEFAULT=off undoes all of it, JOBS_WRITE_DEFAULT=off only the write defaults. */
/* The ERP switches (screen reads, dry runs, saves) have built-in values too: nothing on the live server, reads and dry runs on and saves OFF
   on a test server (lib/erp-defaults.ts). */
const env = withErpDefaults(withJobDefaults(processEnv));
const log = (line: object) => console.log(JSON.stringify({ at: new Date().toISOString(), ...line }));

if (!env('SUPABASE_SERVICE_KEY')) {
  console.error('SUPABASE_SERVICE_KEY is not set. Put it in R-one/backend/.env (copy .env.example) and start again.');
  process.exit(1);
}

const db = new Db(SUPABASE_URL, env('SUPABASE_SERVICE_KEY'), 'backend');
const unverifiedSeen = new Map<string, number>();   // sign-ins with an unverified email, last reported (EMAIL_VERIFIED)
const pgdb = pgFromEnv(env);   // direct database link for all-or-nothing saves (DATABASE_URL in .env)
// what the screens read the lists through: the direct link, or on the owner's PC (tools/pc-check.mjs) the server key, which cannot save here
const listsLink = pgdb || (env('LISTS_BY_KEY') === 'on' ? new ListsByKey(SUPABASE_URL, env('SUPABASE_SERVICE_KEY')) : null);
// optional TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID: alerts go to Telegram; without them they are only logged
const sendAlert = makeAlerter({ env, log });
const alerts = alertsOn(env);
if (!alerts) log({ warn: 'ALERTS REACH NOBODY: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are not both set, so a failed job or a dead database link is only a line in this log' });

/* A CLEAN STOP (lib/shutdown.ts), in place before the queue starts: SIGTERM / SIGINT let open requests and running tasks end for a few
 * seconds, record the jobs that are cut, then exit. The server and the queue are filled in below, when they exist. */
const runningTasks = new RunningTasks();
const cancelTimers: (() => void)[] = [];
let stopServer: StoppableServer | undefined;
let stopQueue: { stop(waitMs: number): Promise<StopResult> } | undefined;
const exit = (code: number) => { process.exit(code); };
const startGate = makeStartGate();   // a stop during startup: nothing new is started after it
onStopSignals(() => { startGate.close(); return shutdown({
  totalMs: shutdownMs(env('SHUTDOWN_SECONDS')),
  stopTimers: () => { for (const cancel of cancelTimers) cancel(); },
  server: () => stopServer,
  queue: () => stopQueue,
  startedAt: t => runningTasks.startedAt(t),
  logRun: r => db.logRun(r),
  closeDb: async () => { await pgdb?.close(); },
  exit, log,
}); }, { on: (signal, fn) => process.on(signal, fn), exit, log });

// public health shows only ok + ms; the error text goes to the log
const dbWatch = listsLink ? makeDbWatch({ ping: () => listsLink.ping(), alert: text => sendAlert(text), log }) : null;
if (dbWatch) {
  await dbWatch.check();
  const dbTimer = setInterval(() => { void dbWatch.check(); }, 60_000);
  dbTimer.unref();
  cancelTimers.push(() => clearInterval(dbTimer));
}
/* THE GO-BACK SWITCH (lib/old-way.ts, GO-BACK.md): the row old_way in backend.controls puts every screen, save and job on the old way at once. */
const oldWay = new OldWay(db, { log });
await oldWay.state();
const gateway = async () => new AmazonGateway({ env, limiter: new DbLimiter(db), controls: await loadControls(db) });
const projectId = env('FIREBASE_PROJECT_ID') || 'price-research-48ff3';
const startedAt = new Date().toISOString();

/* ORDER ALERT LIST (jobs/order-alerts-job.ts): scheduled only when ALERTS_JOB is 'dry' or 'write' and the database link is
 * there. Off by default. 'write' changes live ERP data: never set it without Umesh's yes. */
/* THE TEST SERVER (3 Dec): TIMERS=off = no timed jobs at all, no order-alert job, and never the durable queue (its
 * schema is shared with the live server). Only ONE server may run the timers — the live one; a second copy (the test
 * server on `dev`) answers requests and nothing else. */
const timersOff = env('TIMERS') === 'off';
const alertsMode = timersOff ? 'off' : alertsModeOf(env('ALERTS_JOB'));
const linesOn = env('ORDER_LINES') === 'on';
/* FAST SCREEN READS (3 Dec, erp/reads/*): each screen answers only when its own switch is 'on'; all off by default.
 * Each adds the registers it needs to the ONE shared cache. */
const READS = {
  flow:              { on: env('READ_FLOW') === 'on',              paths: flowSources },
  'finished-goods':  { on: env('READ_FINISHED_GOODS') === 'on',    paths: finishedGoodsSources.map(s => s.path) },
  'quality-control': { on: env('READ_QUALITY_CONTROL') === 'on',   paths: qualityControlPaths },
  'sales-orders':    { on: env('READ_SALES_ORDERS') === 'on',      paths: salesOrdersSources },
  reserve:           { on: env('READ_RESERVE') === 'on',           paths: reserveSources },
  ppc:               { on: env('READ_PPC') === 'on',               paths: ppcSources },   // the PPC board (ppc-one.js)
  'rfd-cover':       { on: env('READ_RFD_COVER') === 'on',         paths: [...new Set([...rfdCoverPaths, ...rfdFeedPaths, ...flowSources])] },   // 12 Dec: Demand "RFD fabric out"; its lines come from the flow read
  payouts:           { on: env('READ_PAYOUTS') === 'on',           paths: [...new Set([...payoutsPaths, ...payoutListsPaths])] },   // 12 Dec: Finance & HR payout lines (rules-biz/payout-rate); money, so rights-checked below
  'printer-allocation': { on: env('READ_PRINTER_ALLOCATION') === 'on', paths: [...new Set([...printerAllocationPaths, ...printerAllocationGroupPaths])] },   // 12 Dec: Printer Allocation capacity (rules-biz/printer-capacity)
};
/* ERP SERVER SAVES' PAGE LOOKUPS (9 Dec, step 2): ERP_ACTION_PAGES=on gives the door the page's own checks (Job Work issue, Finished
 * Goods entry, FBA lists) so those saves can run. Off (the default) = nothing changes: those saves refuse in plain words, as now. */
const actionPagesOn = env('ERP_ACTION_PAGES') === 'on';
const actionPageSources = [...jobWorkPageSources, ...CONSOLE_SOURCES.map(s => s.path), 'pt_fgiLedger', 'pt_salesOrders', 'pt_amzListings'];
/* MORE SCREEN READS (12 Dec): one entry per screen read; each answers only when its switch is 'on' (all off). `guard` = the person must be
 * allowed by the access rules to read EVERY register the read uses, else it is refused with that sentence (money / HR / staff-only data).
 * The vendor portal is not guarded: it shows a vendor only their own branch, decided inside the read from the verified email. */
interface MoreRead {
  name: string; switch: string; paths: readonly string[]; guard?: string;
  guardExtra?: readonly string[];   // more paths the person must be allowed to read (Firestore documents: repl/SP …); not registers
  extraCache?: readonly string[];   // registers the read needs in the cache but that the person is not separately checked on
  make: (c: RegistersCache, x: { fsDoc: (coll: string, id: string) => Promise<unknown>; lines: () => Promise<{ lines: any[] }> }) => { query(raw: unknown, who?: string): Promise<any> };
}
const MORE_READS: MoreRead[] = [
  { name: 'acc-desk', switch: 'READ_ACC_DESK', paths: accDeskPaths, guard: 'Accessories is not open to you.', make: cache => new AccDeskService({ cache }) },
  { name: 'store-shelf', switch: 'READ_STORE_SHELF', paths: storeShelfPaths, guard: 'The store desk is not open to you.', make: cache => new StoreShelfService({ cache }) },   // production-flow moves: no provider yet → typedOnly answers only
  { name: 'customer-orders', switch: 'READ_CUSTOMER_ORDERS', paths: customerOrdersPaths, guard: 'Customer orders are not open to you.',
    guardExtra: ['repl/SP', 'replrows/SP_0'],                // the Amazon column comes from the replenishment snapshot; none there = the column stays empty, never guessed
    make: (cache, x) => {
      const feed = replFeedProvider({ fsDoc: x.fsDoc });
      return new CustomerOrdersService({ cache, amazon: async () => {
        const f = await feed(), sp = f.snapshot.SP?.rows, cpc = f.snapshot.CPC?.rows;
        return sp || cpc ? [...(sp || []), ...(cpc || [])] : null;
      } });
    } },
  { name: 'cutting-issue', switch: 'READ_CUTTING_ISSUE', paths: cuttingIssuePaths, guard: 'Cutting is not open to you.', make: cache => new CuttingIssueService({ cache }) },
  { name: 'masters-usage', switch: 'READ_MASTERS_USAGE', paths: mastersUsagePaths, guard: 'Masters are not open to you.', make: cache => new MastersUsageService({ cache }) },
  { name: 'cloth-per-piece', switch: 'READ_CLOTH_PER_PIECE', paths: clothPerPiecePaths, guard: 'Cloth per piece is not open to you.', make: cache => new ClothPerPieceService({ cache }) },
  { name: 'attendance', switch: 'READ_ATTENDANCE', paths: attendancePaths, guard: 'Attendance is not open to you.', make: cache => new AttendanceService({ cache }) },
  { name: 'production-analysis', switch: 'READ_PRODUCTION_ANALYSIS', paths: productionAnalysisPaths, guard: 'Production analysis (labour value) is not open to you.', make: cache => new ProductionAnalysisService({ cache }) },
  { name: 'karigar-analysis', switch: 'READ_KARIGAR_ANALYSIS', paths: karigarAnalysisPaths, guard: 'Karigar analysis (labour value) is not open to you.', make: cache => new KarigarAnalysisService({ cache }) },
  { name: 'reports-weekly', switch: 'READ_REPORTS_WEEKLY', paths: reportsWeeklyPaths, guard: 'Reports are not open to you.', make: cache => new ReportsWeeklyService({ cache }) },
  { name: 'fba-dispatch', switch: 'READ_FBA_DISPATCH', paths: fbaDispatchPaths, guard: 'FBA dispatch is not open to you.', make: cache => new FbaDispatchService({ cache }) },
  { name: 'vendor-orders', switch: 'READ_VENDOR_ORDERS', paths: vendorOrdersPaths, guard: 'Vendor orders are not open to you.', make: cache => new VendorOrdersService({ cache }) },
  { name: 'vendor-order-requests', switch: 'READ_VENDOR_ORDER_REQUESTS', paths: vendorOrderRequestsPaths, guard: 'Vendor order requests are not open to you.', make: cache => new VendorOrderRequestsService({ cache }) },
  { name: 'vendor-deliveries', switch: 'READ_VENDOR_DELIVERIES', paths: vendorDeliveriesPaths, guard: 'Vendor history is not open to you.', make: cache => new VendorDeliveriesService({ cache }) },
  { name: 'vendor-pay', switch: 'READ_VENDOR_PAY', paths: vendorPayPaths, guard: 'Vendor rates and payouts are not open to you.', make: cache => new VendorPayService({ cache }) },
  { name: 'vendor-portal', switch: 'READ_VENDOR_PORTAL', paths: vendorPortalPaths, make: cache => new VendorPortalService({ cache }) },
];
/* The replenishment snapshot (repl/SP, repl/CPC + replrows, the typed notes repl/prodstatus, the US listings health) is read from ERP data's
 * live copy of Firestore (core.fs_docs) by erp/reads/repl-feed.ts; the order lines come from the Order Console read's own rules. */
MORE_READS.push(
  { name: 'india-projection', switch: 'READ_INDIA_PROJECTION', paths: indiaProjectionPaths, guard: 'India stock and projection are not open to you.',
    guardExtra: ['repl/SP', 'replrows/SP_0', 'repl/prodstatus'], extraCache: CONSOLE_SOURCES.map(s => s.path),
    make: (cache, x) => new IndiaProjectionService({ cache, repl: replFeedProvider({ fsDoc: x.fsDoc }), orderLines: x.lines }) },
  { name: 'replenishment', switch: 'READ_REPLENISHMENT', paths: replenishmentPaths, guard: 'Replenishment is not open to you.',
    guardExtra: ['repl/SP', 'replrows/SP_0', 'repl/prodstatus'], extraCache: CONSOLE_SOURCES.map(s => s.path),
    make: (cache, x) => new ReplenishmentService({ cache, repl: replFeedProvider({ fsDoc: x.fsDoc }), orderLines: x.lines }) },
);
const moreOn = MORE_READS.filter(r => env(r.switch) === 'on');
const anyRead = Object.values(READS).some(r => r.on) || moreOn.length > 0;
const jobs = { ...JOBS };
const timerList = timersOff ? [] : [...TIMERS];
const fsPath = (rel: string) => new URL(rel, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
// ONE copy of the registers and ONE live-page source, shared by the alert job and the Order Console read
const erpCache = listsLink && (alertsMode !== 'off' || linesOn || anyRead || actionPagesOn)
  ? new RegistersCache(listsLink,[...new Set([...SOURCES.map(s => s.path), 'pt_baseDone',
    ...(alertsMode !== 'off' ? ['pt_orderAlerts'] : []),   // only the alert job reads it: not kept in memory for the screens
    ...(linesOn ? CONSOLE_SOURCES.map(s => s.path) : []),
    ...(actionPagesOn ? actionPageSources : []),
    ...Object.values(READS).flatMap(r => (r.on ? r.paths : [])),
    ...moreOn.flatMap(r => [...r.paths, ...(r.extraCache || [])])])]) : null;
const pageWarn = (e: unknown) => log({ warn: 'could not read the live ERP release; using the last one', error: String((e as Error)?.message || e).slice(0, 200) });
// the live page: ERP_PAGE (a fixed file, tests) > this repository's git (a PC with the repo) > GitHub over HTTPS (the Droplet: no git there)
const repoRoot = fsPath('../..');
const erpPage = env('ERP_PAGE') ? env('ERP_PAGE')
  : !erpCache ? ''
  : existsSync(join(repoRoot, '.git')) ? livePageSource(repoRoot, fsPath('../.erp-pages'), { onError: pageWarn })
  : livePageHttpSource(join(tmpdir(), 'rone-erp-pages'), { onError: pageWarn });
if (typeof erpPage === 'function' && 'ready' in erpPage) {
  await erpPage.ready;
  try { const p = erpPage(); log({ msg: 'live ERP page read', sha: p.sha.slice(0, 12) }); } catch (e) { pageWarn(e); }
}
const erpPageFn = () => (typeof erpPage === 'string' ? { path: erpPage, sha: '' } : erpPage());
const erpStorage: Record<string, string> = env('ALERTS_LINE_HOLD') === '1' ? { lineHold: '1' } : {};
/* ORDER CONSOLE READ (erp/order-lines.ts): POST /erp/read/order-lines answers only when ORDER_LINES=on. Read only. */
const copies = new Copies();   // what the screen reads keep between two questions; let go when the memory is nearly full
const readLane = new ReadLane({ log, letGo: () => { copies.letGo(); jobWorkPage?.letGo(); } });
const orderLinesSvc = erpCache && linesOn ? copies.keep(() => new OrderLinesService({ cache: erpCache, page: erpPageFn, storage: erpStorage })) : undefined;
const readDeps = erpCache ? { cache: erpCache, page: erpPageFn, storage: erpStorage } : null;
// the door's page lookups, one shared page + registers copy (erp/job-work-page.ts); none when the switch is off
const jobWorkPage = readDeps && actionPagesOn ? new JobWorkPage(readDeps) : null;
const erpPages = jobWorkPage && erpCache ? {
  jobWorkPage: { ready: async () => { await jobWorkPage.ready(); }, skuOf: jobWorkPage.skuOf, orderCapErr: jobWorkPage.orderCapErr, materials: jobWorkPage.materials,
    cutGuard: jobWorkPage.cutGuard, cutGuardExtra: jobWorkPage.cutGuardExtra, belowIssued: jobWorkPage.belowIssued,
    issueGuard: jobWorkPage.issueGuard, qcDirect: jobWorkPage.qcDirect,
    lineState: jobWorkPage.lineState, printerSku: jobWorkPage.printerSku, scrapOrderOf: jobWorkPage.scrapOrderOf, employeeOf: jobWorkPage.employeeOf,
    orderLine: jobWorkPage.orderLine, lineOpen: jobWorkPage.lineOpen, guessOf: jobWorkPage.guessOf, fbaHas: jobWorkPage.fbaHas, builtSkus: jobWorkPage.builtSkus, orderLines: jobWorkPage.orderLines },
  fgEntry: new FgEntryPage(jobWorkPage, () => erpCache.data as Record<string, any>),
  fbaLists: new FbaListPage(jobWorkPage, () => erpCache.data as Record<string, any>),
} : undefined;
if (actionPagesOn && !erpPages) log({ warn: 'ERP_ACTION_PAGES=on but there is no database link: the page lookups stay off' });
const screenReads: Record<string, { query(raw: unknown, who?: string): Promise<{ ok: boolean; [k: string]: unknown }> }> = {};
// the ERP data as the server key sees it, for the access rules, the rule checker and the screen-lists read
const erpRulesDeps = rulesFromDb(new Db(SUPABASE_URL, env('SUPABASE_SERVICE_KEY'), 'core'));
/* EVERY office read is asked of the access rules first (erp/reads/guard.ts): the person must be allowed to read every register it uses */
const orderLines = orderLinesSvc && guardedRead(orderLinesSvc, [...SOURCES, ...CONSOLE_SOURCES].map(s => s.path), erpRulesDeps, 'The Order Console is not open to you.');
// any screen's lists in one answer, each register behind the access rules (erp/reads/screen-lists.ts); READ_SCREEN_LISTS=on
if (env('READ_SCREEN_LISTS') === 'on') screenReads['screen-lists'] = new ScreenListsService(erpRulesDeps);
if (readDeps) {
  if (READS.flow.on) screenReads.flow = guardedRead(copies.keep(() => new FlowReadService(readDeps)), READS.flow.paths, erpRulesDeps, 'The production flow is not open to you.');
  if (READS['finished-goods'].on) screenReads['finished-goods'] = guardedRead(copies.keep(() => new FinishedGoodsService(readDeps)), READS['finished-goods'].paths, erpRulesDeps, 'Finished goods is not open to you.');
  if (READS['quality-control'].on) screenReads['quality-control'] = guardedRead(copies.keep(() => new QualityControlService(readDeps)), READS['quality-control'].paths, erpRulesDeps, 'Quality control is not open to you.');
  if (READS['sales-orders'].on) screenReads['sales-orders'] = guardedRead(copies.keep(() => new SalesOrdersService(readDeps)), READS['sales-orders'].paths, erpRulesDeps, 'Sales orders are not open to you.');
  if (READS.reserve.on) screenReads.reserve = guardedRead(copies.keep(() => new ReserveService(readDeps)), READS.reserve.paths, erpRulesDeps, 'Reserved stock is not open to you.');
  if (READS.ppc.on) screenReads.ppc = guardedRead(copies.keep(() => new PpcBoardService(readDeps)), READS.ppc.paths, erpRulesDeps, 'The PPC board is not open to you.');
  if (READS['rfd-cover'].on) {
    const flowForCover = copies.keep(() => new FlowReadService(readDeps));
    screenReads['rfd-cover'] = guardedRead(copies.keep(() => new RfdCoverService({ cache: readDeps.cache, ...rfdCoverProviders(readDeps.cache, { flowLines: () => flowForCover.current() }) })), READS['rfd-cover'].paths, erpRulesDeps, 'RFD fabric cover is not open to you.');
  }
  if (READS.payouts.on) {
    // payout money: the person must be allowed (by the access rules) to read every register the payout uses, else it is refused
    screenReads.payouts = guardedRead(copies.keep(() => new PayoutsService({ cache: readDeps.cache })), payoutsPaths, erpRulesDeps, 'Finance and HR payouts are not open to you.');
    screenReads['payout-lists'] = guardedRead(copies.keep(() => new PayoutListsService({ cache: readDeps.cache })), payoutListsPaths, erpRulesDeps, 'Finance and HR payouts are not open to you.');
  }
  const sharedLines = copies.keep(() => new OrderLinesService(readDeps));   // one copy of the order lines for the reads that need them (India, Replenishment)
  const more = { fsDoc: erpRulesDeps.fsDoc!, lines: () => sharedLines.current() };
  for (const r of moreOn) {
    const svc = copies.keep(() => r.make(readDeps.cache, more));
    screenReads[r.name] = !r.guard ? svc : guardedRead(svc, [...r.paths, ...(r.guardExtra || [])], erpRulesDeps, r.guard);
  }
  if (READS['printer-allocation'].on) screenReads['printer-allocation'] = guardedRead(copies.keep(() => new PrinterAllocationService({ cache: readDeps.cache, groups: new PrinterGroupsService({ cache: readDeps.cache, page: readDeps.page, storage: readDeps.storage }).provide })), READS['printer-allocation'].paths, erpRulesDeps, 'Printer allocation is not open to you.');
}
if (alertsMode !== 'off' && pgdb && erpCache) {
  jobs['order-alerts'] = makeOrderAlertsJob({
    pg: pgdb, mode: alertsMode, log, cache: erpCache,
    // the page code the staff run: the commit tagged live-site (ERP_PAGE = a fixed file instead, for tests)
    pagePath: erpPageFn,
    storage: erpStorage,
  });
  timerList.push({ name: 'orderalerts', schedule: 'every 5 minutes', tasks: () => [{ job: 'order-alerts' }] });
}
/* THE SHOPIFY JOBS (E9, from Pricing-API ShopifyCache.gs / ShopifySkuSales.gs): each is OFF unless its switch is 'dry' or 'write'.
 * 'dry' fetches, compares with what ERP data holds and writes NOTHING; 'write' writes (only with Umesh's yes, and only after the
 * Apps Script trigger is removed: see APPS-SCRIPT-CHANGES.md). Like order-alerts, a switched-on job brings its own timer; a
 * test server (TIMERS=off) never runs them. They need SHOPIFY_SP_/SHOPIFY_CPC_ DOMAIN + TOKEN in the server's .env. */
const cacheJobMode = cacheMode(env('SHOPIFY_CACHE_JOB'));
const skuJobMode = skuMode(env('SHOPIFY_SKU_JOB'));
if ((cacheJobMode !== 'off' || skuJobMode !== 'off') && !timersOff) {
  const coreDb = new Db(SUPABASE_URL, env('SUPABASE_SERVICE_KEY'), 'core');
  const source = new SupabaseDocSource(coreDb);
  if (cacheJobMode !== 'off') {
    jobs['shopify-cache'] = makeShopifyCacheJob({
      mode: cacheJobMode, source, log,
      sink: new SupabaseDocSink(coreDb, { allowed: [META_COLL, DAYS_COLL] }),
      alert: async (subject, body) => { await sendAlert(`${subject}: ${body}`); },
    });
    timerList.push({ name: 'shopifycache', schedule: 'every 5 minutes', tasks: () => [{ job: 'shopify-cache' }] });
  }
  if (skuJobMode !== 'off') {
    jobs['shopify-sku-sales'] = makeShopifySkuSalesJob({ mode: skuJobMode, source, log, sink: new SupabaseDocSink(coreDb, { allowed: [SKU_COLL] }) });
    timerList.push({ name: 'shopifyskusales', schedule: '30 2 * * *', tasks: () => [{ job: 'shopify-sku-sales' }] });   // 02:30 India time, both stores; both queues run a plain daily cron
  }
  log({ msg: 'Shopify jobs on', cache: cacheJobMode, skuSales: skuJobMode });
}
/* THE INVENTORY JOBS (E9, from Pricing-API InvSync.gs, writing the `inventory` tables): each is OFF unless its switch is 'dry' or 'write'.
 * 'dry' reads Amazon, compares with what the tables hold and writes NOTHING; 'write' only with Umesh's yes. Each switched-on job brings
 * its own timer (as the InvSync schedule: orders 6 h, shipments and stock 3 h at fixed India times (jobs/inv-times.ts), catalogue every 24 h); a test server (TIMERS=off) runs none.
 * The history load (inv-orders step 'hist') has a timer of its own (every 30 minutes, write mode only) that ends itself: a brand whose
 * history is loaded answers from its progress record without calling Amazon. Needs the `inventory` schema exposed. */
const invModes = {
  orders: invOrdersMode(env('INV_ORDERS_JOB')), shipments: invMode(env('INV_SHIPMENTS_JOB')),
  catalog: catMode(env('INV_CATALOG_JOB')), stock: invStockMode(env('INV_STOCK_JOB')),
};
/* Stock and snapshot in the SAME mode: the snapshot run waits for a stock run of the same tick (jobs/dry-stock.ts, in memory only). Both dry: the
 * stock run also hands over its fresh rows. Both write: a signal only; the rows are read from the table. Different modes: no link. */
const dryStock = invModes.stock !== 'off' && replSnapMode(env('REPL_SNAP_JOB')) === invModes.stock ? new DryStock() : undefined;
/* Only a client object: nothing is read or written until a job or the age route uses it. */
const invStore = new SupabaseInventoryStore(new Db(SUPABASE_URL, env('SUPABASE_SERVICE_KEY'), 'inventory'));
/* FBA inventory age (InventoryAge.gs): the routes ?age=create / ?age=poll. They answer "belongs to apps-script" and call nothing
 * until `owner:inventory-age` is set to backend in backend.controls (Umesh's yes), so registering them changes nothing today. */
const ageRoutes = makeInventoryAgeRoute({ parents: storeParentSource(invStore) });
// MCF routes answer "belongs to apps-script" until owner:mcf = backend; create also needs MCF_CREATE=on.
const mcfRoutes = makeMcfRoutes();
if (Object.values(invModes).some(m => m !== 'off') && !timersOff) {
  const store = invStore;
  if (invModes.orders !== 'off') {
    jobs['inv-orders'] = makeInvOrdersJob({ mode: invModes.orders, store, log });
    timerList.push({ name: 'invorders', schedule: 'every 6 hours', tasks: () => [{ job: 'inv-orders', args: { step: 'ord' } }] });
    // the history from 1 Jan 2025, a few windows a tick until done (then each tick is a free look at the progress record); write mode only
    timerList.push({ name: 'invhist', schedule: HIST_TIMER_SCHEDULE, tasks: () => histTasks(invModes.orders) });
  }
  if (invModes.shipments !== 'off') {
    jobs['inv-shipments'] = makeInvShipmentsJob({ mode: invModes.shipments, store, log });
    timerList.push({ name: 'invshipments', schedule: SHIPMENTS_SCHEDULE, tasks: () => [{ job: 'inv-shipments' }] });
  }
  if (invModes.catalog !== 'off') {
    jobs['inv-catalog'] = makeInvCatalogJob({ mode: invModes.catalog, store, log });
    timerList.push({ name: 'invcatalog', schedule: 'every 24 hours', tasks: () => [{ job: 'inv-catalog' }] });   // once a day (InvSync ran it at 06:00), counted from the start of the server
  }
  if (invModes.stock !== 'off') {
    jobs['inv-stock'] = makeInvStockJob({ mode: invModes.stock, store, dryStock, log });
    timerList.push({ name: 'invstock', schedule: STOCK_SCHEDULE, tasks: () => [{ job: 'inv-stock' }] });
  }
  log({ msg: 'Inventory jobs on', ...invModes });
}
/* THE THREE READERS OF THE INVENTORY TABLES (jobs/inventory-wiring.ts): job repl-snap (REPL_SNAP_JOB, after the stock), job order-audits
 * (ORDER_AUDITS_JOB, no timer: Apps Script only ran it by hand) and the routes imgsku / piclinks (refused until owner:catalog is backend).
 * Each job is OFF unless its switch is 'dry' or 'write'; with all off no database client is built for them. */
const invPieces = wireInventoryPieces({
  env, timersOff, store: invStore, dryStock, jobs, timerList, log,
  coreDb: () => new Db(SUPABASE_URL, env('SUPABASE_SERVICE_KEY'), 'core'),
  alert: async text => { await sendAlert(text); },
});
/* MIS (src/mis, jobs/mis-live.ts and jobs/mis-feeds.ts): Sellora's two ticks, moved off Firebase into this backend.
 * Each is scheduled only when its own switch is "on", and never on the test server (TIMERS=off) — only ONE copy may
 * run them, or Amazon is asked for everything twice. The jobs check the same switch themselves, so a task queued by
 * hand while the switch is off does nothing either.
 *
 * Both schedules must stay in the "every N minutes" form: the durable queue turns that into cron, and the in-memory
 * queue only understands that form, "M H * * *" and "M *\/N * * *" (local-queue.ts) and would skip any other cron. They coincide on the
 * hour, which is safe: every step catches its own errors, and the feeds run paces itself inside (feeds.ts, due()). */
if (!timersOff && env('MIS_LIVE') === 'on') {
  timerList.push({ name: 'mislive', schedule: 'every 30 minutes', tasks: () => [{ job: 'mis-live' }] });
}
if (!timersOff && env('MIS_FEEDS') === 'on') {
  timerList.push({ name: 'misfeeds', schedule: 'every 60 minutes', tasks: () => [{ job: 'mis-feeds' }] });
}
// The fast sales tick (jobs/mis-sales.ts): the two cheap steps only, so the dashboard's sales are minutes old
// instead of up to half an hour. It has NO switch of its own to turn on — it follows MIS_LIVE, so that blanking
// MIS_LIVE (the rollback for the whole MIS move) stops this too instead of leaving it calling Amazon beside the
// Firebase functions. MIS_SALES=off stops only this one; nothing is lost, mis-live still does both steps.
if (!timersOff && env('MIS_LIVE') === 'on' && env('MIS_SALES') !== 'off') {
  timerList.push({ name: 'missales', schedule: 'every 5 minutes', tasks: () => [{ job: 'mis-sales' }] });
}
for (const [name, job] of Object.entries(jobs)) jobs[name] = withOldWay(job, oldWay);     // after the last job is added: each asks the go-back switch first
const runOne = runningTasks.wrap((t: Task) => runTask(t, { jobs, env, db, gateway }));   // remembered while it runs, for the clean stop
const qOpts = { concurrency: Number(env('QUEUE_CONCURRENCY')) || 2, log };
const runAtStart = env('RUN_AT_START') !== 'no';

// QUEUE=durable keeps tasks and timers in the database (schema pgboss), so a restart loses nothing.
// Anything else: the in-memory queue, as before.
let timers: string[];
let queueStats: () => object;
const dbUrl = env('DATABASE_URL') || env('SUPABASE_DB_URL');
if (timersOff) log({ msg: 'TIMERS=off: no timed jobs on this server (a test server)' });
await startGate.pass();
if (env('QUEUE') === 'durable' && dbUrl && !timersOff) {
  const pq = new PgQueue(dbUrl, runOne, qOpts);
  stopQueue = { stop: async waitMs => {
    const ended = await Promise.race([pq.stop(waitMs).then(() => true, () => false), new Promise<boolean>(r => setTimeout(() => r(false), waitMs))]);
    const running = runningTasks.list();
    return { finished: ended && running.length === 0, running, dropped: [] };   // waiting tasks stay in the database
  } };
  let last: object = { durable: true };
  const refresh = async () => { last = await pq.stats(); };
  try {
    await pq.start();
    timers = await pq.startTimers(timerList, { runAtStart, log });
    await refresh();
  } catch (e) {
    await startGate.pass();          // a stop during these steps closes the queue under them: wait there for the clean stop, do not crash it
    throw e;
  }
  setInterval(() => { refresh().catch(() => { /* the last known figures stay */ }); }, 15_000).unref();
  queueStats = () => last;
  // the durable queue does not say which task failed: alert when its failed count goes up (checked every 30 s; counts start at this process's start)
  let lastFailed = 0;
  setInterval(() => {
    try {
      const failed = Number((queueStats() as { failed?: unknown }).failed) || 0;
      if (failed > lastFailed) void sendAlert(`R-one backend: job queue failed count rose to ${failed}`);
      lastFailed = Math.max(lastFailed, failed);
    } catch { /* never let the watcher stop the server */ }
  }, 30_000).unref();
} else {
  // a failed job is alerted by name with its error, at most once in 30 minutes per job
  const lq = new LocalQueue(runOne, { ...qOpts, onFailed: r => alertJobFailed(sendAlert, r) });
  stopQueue = lq;
  timers = startTimers(timerList, t => lq.enqueue(t), { runAtStart, log, onStarted: cancel => { cancelTimers.push(cancel); } });
  queueStats = () => ({ durable: false, ...lq.stats() });
}
const timersSkipped = timerList.map(t => t.name).filter(n => !timers.includes(n));   // switched on but never run: shown in /health

const port = Number(env('PORT')) || 8080;
const host = env('HOST') || '127.0.0.1';
await startGate.pass();
stopServer = await startServer({
  env, db, gateway, log,
  // EMAIL_VERIFIED=refuse turns away emails Firebase has not verified; until then they are logged (once an hour each)
  verifyIdToken: t => verifyFirebaseIdToken(t, projectId, {
    unverified: env('EMAIL_VERIFIED') === 'refuse' ? 'refuse' : 'log',
    // EMAIL_VERIFIED_ALLOW = comma list of domains (e.g. thefabricrush.com,vendors-tfr.app: PIN-login made-up addresses) let through, unlogged
    allowDomains: parseAllowDomains(env('EMAIL_VERIFIED_ALLOW')),
    // ERP_REQUIRE_VERIFIED=on: an email Firebase has not verified is not let in at all (off by default)
    requireVerified: env('ERP_REQUIRE_VERIFIED') === 'on',
    onRefusedUnverified: e => log({ signIn: 'turned away: this email is not verified with Firebase', who: e }),
    onUnverified: (e, i) => { const k = e.toLowerCase(), n = Date.now(); if ((unverifiedSeen.get(k) || 0) < n - 3_600_000) { unverifiedSeen.set(k, n); log({ signIn: 'email not verified', who: e, mode: i.mode, wouldRefuse: i.wouldRefuse }); } },
  }),
  erpRules: erpRulesDeps,
  // THE RULES AS THE GATE (all three off / as today by default): ERP_RULES=enforce refuses what the business rules refuse (month lock,
  // required fields, ranges, add-only …); ERP_ACCESS=notes logs where the access rules disagree with the database, =enforce refuses first;
  // ERP_ACTIONS_OPEN=on gives every server save its route. Try each on the test server before the live one (SWITCH-ON.md).
  erpRuleMode: env('ERP_RULES') === 'enforce' ? 'enforce' : 'notes',
  erpAccessMode: accessModeOf(env('ERP_ACCESS')),
  erpActionsOpen: env('ERP_ACTIONS_OPEN') === 'on',
  erpDry: env('ERP_DRY') === 'on',
  erpSavesOff: env('ERP_SAVES') === 'off',
  oldWay: () => oldWay.on(),
  apiRoutes: [...ROUTES, ...ageRoutes, ...invPieces.routes, ...mcfRoutes],
  saveRoutes: SAVE_ROUTES,
  orderLines,
  screenReads,
  readLane,
  // all-or-nothing actions (due receive) run as the signed-in person over the direct link; off without DATABASE_URL
  erpTx: pgdb ? (work, email) => pgdb.tx(work, email) : undefined,
  erpPages,
  health: () => {
    const queue = queueStats();
    const link = dbWatch?.state();
    void oldWay.state();   // looked at again for the next caller: /health itself never waits for the database
    const ok = isHealthy({ dbConfigured: !!listsLink, lastOk: !!link?.last.ok, lastOkAt: link?.lastOkAt ?? null, now: Date.now() });
    return { ok, startedAt, oldWay: oldWay.lastKnown(), timers, timersSkipped, alerts, queue, reads: readLane.state(), database: link ? link.last : { ok: false, configured: false } };
  },
}, port, host);

log({ msg: `R-one backend running on http://${host}:${port}`, timers, check: `http://${host}:${port}/health` });
