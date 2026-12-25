/* HOW MUCH MEMORY THE SCREEN READS TAKE (24 Dec). The live server (384 MB container) restarted after four heavy reads came together. This
 * tool answers: does each read, and all of them one after another, stay inside 384 MB, and would 256 MB do for a test server?
 *
 *   node tools/read-memory.mjs                    every read, all in turn, four at once; for the 384 MB and the 256 MB container
 *   node tools/read-memory.mjs --box=384          one container size
 *   node tools/read-memory.mjs --heap=300         one heap limit of your own (MB) instead of the one Node picks for the container
 *   node tools/read-memory.mjs --only=flow,all    some of the runs
 *
 * NO DATABASE, NO NETWORK: the registers are made up (MU- SKUs, "Person 12"), as big as the real ones of 24 Dec (REAL_MB), and a stand-in
 * for the database link hands them over as text, the way the real link does. The rest is the real thing: RegistersCache, the reads, the page's
 * own code (ERP/frontend/app/public/index.html), ReadLane and Copies, put together as src/standalone.ts does.
 *
 *   node tools/read-memory.mjs --old=272 --only=…  the same with --max-old-space-size, as a compose file would set it in NODE_OPTIONS
 *   node tools/read-memory.mjs --find             the smallest heap limit each run survives (slow: about 20 minutes for all)
 *   node tools/read-memory.mjs --heap=1500 --only=answers   a fingerprint of 70 answers: the same before and after a change of a read
 *
 * THE RUNS beside the reads by name: "all" every read in turn, twice, through the line as the server has it; "all-noguard" the same without its
 * rule for "nearly full"; "four" and "four-noguard" four persons at once through the line; "together" four at once with no line (as before
 * 24 Dec). Since 25 Dec the line itself lets the copies of one screen go before a different one is worked out, so all of these but "together" do.
 *
 * THE LIMIT. The container starts "node src/standalone.ts" with no memory option (Dockerfile), so Node picks its own heap limit from the
 * container's memory: about HALF of it, as far as we know (not measured: that needs the container). The server's log says the true one, as
 * heapMaxMb, when a read is not started. That limit, not the 384 MB, is the first wall. So --find is the answer that holds either way.
 *
 * READ THE NUMBERS SO: heap + external are the same on Windows and Linux, near enough. rss is not (Windows counts the working set), so it
 * is only a hint here. Every run is a new process, so one read never helps or harms the next. */

process.env.TZ = process.env.TZ || 'Asia/Kolkata';   // as the server (standalone.ts)

import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import v8 from 'node:v8';

const SELF = fileURLToPath(import.meta.url);
const PAGE = process.env.ERP_PAGE || fileURLToPath(new URL('../../../ERP/frontend/app/public/index.html', import.meta.url));
const MB = 1048576, mb = n => Math.round(n / MB * 10) / 10;

/* ================= the made-up registers, as big as the real ones ================= */
/** JSON text, in millions of bytes, 24 Dec. Registers not named here were under 0.07 and are left empty unless a rule needs them. */
const REAL_MB = { pt_masterDB: 6.12, pt_orderBook: 5.86, pt_baseDone: 4.57, pt_vendorOrders: 3.35, pt_qcChecks: 3.06, pt_salesOrders: 3.04, pt_ppc: 2.39,
  pt_flowChallans: 1.97, pt_flowPrintOrders: 1.74, pt_customSkus: 1.16, pt_fgiLedger: 0.82, pt_fabInvLedger: 0.77, pt_flowDemand: 0.52, pt_shopProd: 0.51,
  pt_cuttingData: 0.45, pt_masters: 0.25, pt_baseData: 0.20, pt_amzListings: 0.19, pt_obDeleteReqs: 0.14, pt_fgiSettings: 0.09 };

function makeRegisters() {
  let seed = 20261224;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };   // always the same registers
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[Math.floor(rnd() * a.length)], pad = (n, w = 2) => String(n).padStart(w, '0');
  const DAY = 864e5, NOW = Math.floor(Date.now() / DAY) * DAY;   // the start of today: the same registers all day, so two runs can be compared
  const at = (age, h = 11) => new Date(NOW - age * DAY - h * 6e4);
  const iso = d => d.toISOString(), day = d => iso(new Date(+d + 5.5 * 36e5)).slice(0, 10);
  const dmy = d => { const s = day(d); return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}, ${pad(int(9, 19))}:${pad(int(0, 59))}`; };
  const who = () => `person${int(1, 30)}@made-up.test`, karigar = () => `Person ${int(1, 90)}`;
  const PRN = Array.from({ length: 14 }, (_, i) => ({ code: `P${pad(i + 1)}`, name: `Made Up Printer ${i + 1}` }));
  const KINDS = [['Tablecloth', 'Rectangular Tablecloth', '60x90'], ['Tablecloth', 'Round Tablecloth', '70 Round'], ['Table Runner', 'Table Runner', '14x72'],
    ['Napkin', 'Mitred Corner Napkin', '20x20'], ['Pillow Cover', 'Piping Pillow Cover', '18x18'], ['Curtain', 'Rod Pocket Curtain', '50x84'], ['Quilt', 'Kantha Quilt', '90x108']];
  const COLORS = ['Indigo Blue', 'Sage Green', 'Terracotta', 'Mustard', 'Rose Pink', 'Charcoal'], FAB = ['Cotton Sheeting 82', 'Cotton Canvas 58', 'Slub 63', 'Linen Mix 60'];
  const note = 'made up — not a real record';          // the long dash is there on purpose: one such letter doubles the text in memory, as in the real lists

  /* the master: ~45 columns a row */
  const master = [];
  for (let i = 0; i < 5600; i++) {
    const [articleType, subtype, size] = KINDS[i % KINDS.length];
    master.push({ sku: `MU${pad(1 + (i >> 3), 4)}-${pad(i % 8 + 1)}`, brand: i % 3 ? 'Brand A' : 'Brand B', articleType, subtype, color: COLORS[i % 6], size, fabric: FAB[i % 4], consumption: (i % 9) / 4 + 0.75,
      packOf: i % 5 ? 1 : 4, cuttingRequired: i % 4 ? 'Yes' : 'No', isZip: articleType === 'Pillow Cover' ? 'Yes' : 'No', zipQty: '', chainLength: articleType === 'Pillow Cover' ? 17 : '', printRequired: 'Yes', printMode: '', printDirection: 'Straight',
      isRuffle: 'No', ruffleFabric: '', liningFabric: '', labelType: 'Woven', hangTag: 'Yes', polybag: '12x16', cartonQty: 40, weightGrams: 380 + i % 200, lengthCm: 30, widthCm: 25, heightCm: 4,
      hsn: '6302', gst: 5, mrp: 1999, inventoryValuationPrice: 210 + i % 300, stitchingRate: 18, fnsku: `X00MU${pad(i, 5)}`, asin: `B0MU${pad(i, 6)}`, parentAsin: `B0MP${pad(i >> 3, 6)}`, upc: `89000${pad(i, 7)}`,
      title: `${COLORS[i % 6]} ${subtype} ${size} hand block print cotton`, imageUrl: `https://img.made-up.test/${pad(i, 6)}.jpg`, season: 'All', status: 'Active', remarks: '', addedAt: iso(at(400 - i % 300)), addedBy: who(), updatedAt: iso(at(i % 90)), updatedBy: who() });
  }

  /* the order lines, oldest first: ~340 days of orders; everything else hangs on them */
  const N = 13200, lines = [];
  let no = '', left = 0, kind = 'AMZ', age = 0, n = 0;
  for (let i = 0; i < N; i++) {
    if (left <= 0) {
      const p = rnd(); kind = p < 0.62 ? 'SHP' : p < 0.68 ? 'ONL' : p < 0.76 ? 'B2B' : 'AMZ';
      left = kind === 'AMZ' ? int(25, 60) : kind === 'B2B' ? int(8, 30) : int(1, 3); age = 340 * (1 - i / N); n++;
      const d = day(at(age));
      no = kind === 'AMZ' ? `AMZ-${d.slice(8, 10)}${d.slice(5, 7)}${d.slice(0, 4)}-${pad(n % 97, 2)}${n}-${n % 2 ? 'AIR' : 'SEA'}` : `${kind}-${10000 + n}`;
    }
    left--;
    const mto = kind === 'SHP' || kind === 'ONL', m = master[int(0, master.length - 1)], done = rnd() < (age - 12) / 45;
    lines.push({ orderNo: no, kind, mto, m, sku: m.sku, qty: mto ? int(1, 4) : int(12, 300), age, done, stage: done ? 9 : int(0, 6), printer: pick(PRN), key: `${no}__${m.sku}`.replace(/[.#$[\]/]/g, '_') });
  }
  const seen = new Set(), all = lines.filter(l => !seen.has(l.key) && seen.add(l.key)), newest = all.slice().reverse();

  const R = {};
  /** Rows from `make` until the list is as big as the real one. A list whose lines run out first is filled up with a longer note. */
  const fill = (name, from, make) => {
    const want = REAL_MB[name] * 1e6, out = {}; let size = 2, count = 0;
    for (const l of from) { if (size >= want) break; const r = make(l); if (!r) continue; for (const [k, v] of r) { out[k] = v; size += JSON.stringify(v).length + k.length + 4; count++; } }
    const short = Math.floor((want - size) / Math.max(1, count));
    if (short > 12) for (const v of Object.values(out)) v.note = 'made up — '.repeat(Math.ceil(short / 10)).slice(0, short - 10);
    R[name] = out; return out;
  };
  let id = 0; const nid = p => `${p}_${(1e9 + ++id).toString(36)}`;

  fill('pt_masterDB', master, m => [[m.sku, m]]);
  /* Job Work: a finished row sits under the day it was finished, an open one in pt_baseData */
  const baseOf = (l, got) => { const rid = nid('bd'), a = Math.max(0, l.age - int(6, 12)); l.baseId = rid; l.recvAge = Math.max(0.2, a - 5); l.got = got;
    return { id: rid, orderNo: l.orderNo, sku: l.sku, empName: karigar(), empType: id % 3 ? 'Company Contractor' : 'External Contractor', articleType: l.m.articleType, articleSubtype: l.m.subtype, color: l.m.color, size: l.m.size,
      issueDate: dmy(at(a)), issuePieces: l.qty, receivedPieces: got, rejectionPieces: 0, pendingPieces: l.qty - got, frozen: got >= l.qty, receivingDate: got ? dmy(at(l.recvAge)) : '', receipts: got ? { r1: { at: dmy(at(l.recvAge)), qty: got, by: who() } } : {},
      material: 'thread, label', remarks: '', addedAt: iso(at(a)), addedBy: who(), recvBy: got ? who() : '' }; };
  const flat = fill('pt_baseDone', newest.filter(l => l.done && !(l.mto && l.age > 80)), l => { l.inBase = true; const b = baseOf(l, l.qty); return [[b.id, b]]; });
  R.pt_baseDone = {}; const byBase = new Map(newest.filter(l => l.inBase).map(l => [l.baseId, l]));
  for (const [k, v] of Object.entries(flat)) { const d = day(at(byBase.get(k).recvAge)); (R.pt_baseDone[d] = R.pt_baseDone[d] || {})[k] = v; }
  fill('pt_baseData', newest.filter(l => !l.done && l.stage >= 4), l => { l.inBase = true; const b = baseOf(l, l.stage >= 5 ? Math.floor(l.qty * 0.6) : 0); return [[b.id, b]]; });
  const made = newest.filter(l => l.inBase && l.got > 0);
  fill('pt_qcChecks', made, l => Array.from({ length: l.qty > 200 ? 2 : 1 }, (_, i) => { l.checked = true; const part = Math.ceil(l.got * (l.done ? 1 : 0.5) / (l.qty > 200 ? 2 : 1)), bad = !l.done && l.qty > 9 ? 1 : 0, rid = nid('qc');
    return [rid, { id: rid, baseId: l.baseId, orderNo: l.orderNo, sku: l.sku, brand: l.m.brand, articleType: l.m.articleType, articleSubtype: l.m.subtype, color: l.m.color, size: l.m.size, date: day(at(Math.max(0, l.recvAge - 1))), checked: part, ok: part - bad, forAlteration: bad, rejected: 0,
      dept: bad ? 'Alteration' : '', spotting: 0, touching: 0, checkedBy: karigar(), empName: karigar(), remarks: '', addedAt: iso(at(Math.max(0, l.recvAge - 1))), addedBy: who() }]; }));
  fill('pt_cuttingData', newest.filter(l => l.done || l.stage >= 3), l => { const rid = nid('cd'); l.wasCut = true;
    return [[rid, { id: rid, orderNo: l.orderNo, sku: l.sku, articleType: l.m.articleType, articleSubtype: l.m.subtype, color: l.m.color, size: l.m.size, pieces: l.qty, fabric: l.m.fabric, metres: l.qty * 1.2, cutDate: dmy(at(Math.max(0, l.age - 5))), addedAt: iso(at(Math.max(0, l.age - 5))), addedBy: who() }]]; });
  /* the order book, the newest lines first (the open ones must be in it): a finished line that QC never saw is finished from ready stock; a
   * finished Shopify one, and a line older than the Finished Goods ledger goes back, has the mark that ends it (else the PPC board shows it for ever) */
  fill('pt_orderBook', newest, l => { const rid = nid('ob'), t = iso(at(l.age));
    return [[rid, { id: rid, orderNo: l.orderNo, sku: l.sku, qty: l.qty, orderDate: day(at(l.age)), src: l.kind, brand: l.m.brand, articleType: l.m.articleType, articleSubtype: l.m.subtype, color: l.m.color, size: l.m.size, itemName: l.m.title, buyerName: l.mto ? '' : 'Made Up Buyer', uploadedAt: t, openedAt: t, uploadedBy: who(),
      ...(l.mto ? { shopOrderNo: '#' + l.orderNo.slice(4), shopOrderId: '61' + l.orderNo.slice(4), shopQty: l.qty, pcs: l.qty, shopImg: l.m.imageUrl } : {}), ...(l.done && (l.mto || l.age > 90) ? { shopDoneAt: iso(at(Math.max(0, l.age - 9))), shopDoneWhy: 'fulfilled' } : {}),
      ...(l.done && !l.mto && !l.checked ? { stockDone: l.qty } : {}), remarks: id % 40 ? '' : note }]]; });
  const orders = new Map(); all.filter(l => !l.mto).forEach(l => { if (!orders.has(l.orderNo)) orders.set(l.orderNo, []); orders.get(l.orderNo).push(l); });
  fill('pt_salesOrders', [...orders.values()].reverse(), ls => { const a = ls[0].age + 3, d = day(at(a - 40));
    return [[ls[0].orderNo, { _id: ls[0].orderNo, status: 'approved', channel: ls[0].kind, buyerName: 'Made Up Buyer', orderDate: day(at(a)), deliveryDate: d, saleMonth: day(at(a - 60)).slice(0, 7), shipMode: 'SEA', approvedAt: iso(at(a)), approvedBy: who(),
      lines: ls.map(l => ({ lineId: nid('ln'), sku: l.sku, qty: l.qty, brand: l.m.brand, articleType: l.m.articleType, articleSubtype: l.m.subtype, color: l.m.color, size: l.m.size, deliveryDate: d, priority: 'P2', notes: '', fnsku: l.m.fnsku })) }]]; });

  /* the production flow: plans of the lines since 10 Oct (the page's flowFrom), cloth out to the printers and back */
  const FROM = Date.parse('2026-10-09T18:30:00Z');
  const flow = newest.filter(l => +at(l.age) >= FROM && !(l.kind === 'SHP' && l.age < 55) && (l.done || l.stage >= 1));
  const cloth = l => Math.round(l.qty * 1.2 * 100) / 100;
  fill('pt_ppc', flow, l => { l.plan = true; const t = iso(at(Math.max(0, l.age - 1)));
    return [[l.key, { orderNo: l.orderNo, sku: l.sku, qty: l.qty, route: 'inhouse', emb: null, outVendor: '', printer: { ...l.printer, why: '' }, rufflePrinter: null, fabric: { name: l.m.fabric, perPc: 1.2, metres: cloth(l), how: 'master data' },
      acc: [{ code: l.done || l.stage >= 2 ? '' : 'MU-LBL', what: 'Woven label', qty: l.qty }], extra: [{ what: 'Polybag 12x16', qty: l.qty, unit: 'pcs' }], print: { need: true, as: 'fabric' }, dates: { cut: day(at(l.age - 8)), qc: day(at(l.age - 18)), ready: day(at(l.age - 25)) },
      changes: [{ at: t, by: who(), ready: ['', day(at(l.age - 25))] }], note: '', gaps: [], at: t, firstAt: t, lotAt: t, by: who() }]]; });
  const planned = flow.filter(l => l.plan), sent = planned.filter(l => l.done || l.stage >= 2);
  fill('pt_flowDemand', sent, l => [[l.key, { orderNo: l.orderNo, sku: l.sku, fabricReady: { at: iso(at(Math.max(0, l.age - 2))), by: who(), challan: 'made up' } }]]);
  const groups = (ls, size) => { const m = new Map(); ls.forEach(l => { const k = l.printer.code; if (!m.has(k)) m.set(k, [[]]); const g = m.get(k); if (g[g.length - 1].length >= size) g.push([]); g[g.length - 1].push(l); }); return [...m.values()].flat(); };
  const month = l => day(at(Math.max(0, l.age - 2))).slice(0, 7).replace('-', '');
  fill('pt_flowChallans', groups(sent, 6), g => { const cno = `RFD-${month(g[0])}-${++id}`, back = g.filter(l => l.done || l.stage >= 3), t = at(Math.max(0, g[0].age - 2));
    return [[cno, { no: cno, date: day(t), orderNo: [...new Set(g.map(l => l.orderNo))].join(', '), orders: [...new Set(g.map(l => l.orderNo))], vendor: g[0].printer, at: iso(t), by: who(),
      lines: g.map(l => ({ key: l.key, orderNo: l.orderNo, sku: l.sku, item: l.m.title, articleType: l.m.articleType, color: l.m.color, size: l.m.size, print: { kind: 'fabric', what: 'running cloth', dir: 'Straight' }, extras: [], fabric: l.m.fabric, pcs: l.qty, metres: cloth(l), swatch: l.m.imageUrl })),
      ...(back.length ? { receipts: { r1: { at: iso(at(Math.max(0, g[0].age - 6))), date: day(at(Math.max(0, g[0].age - 6))), by: who(), items: Object.fromEntries(back.map(l => [l.key, cloth(l)])) } } } : {}), ...(back.length === g.length ? { closed: { at: iso(t), by: who(), why: 'all received' } } : {}) }]]; });
  fill('pt_flowPrintOrders', groups(planned, 6), g => { const pno = `PRN-${month(g[0])}-${++id}`, t = iso(at(Math.max(0, g[0].age - 1)));
    return [[pno, { no: pno, orderNo: g[0].orderNo, printer: g[0].printer, at: t, by: who(), date: t.slice(0, 10), items: Object.fromEntries(g.map(l => [l.key, { orderNo: l.orderNo, sku: l.sku, item: l.m.title, unit: 'm', pcs: l.qty, metres: cloth(l), fabric: l.m.fabric, color: l.m.color, size: l.m.size,
      print: { kind: 'fabric', what: 'running cloth', dir: 'Straight' }, extras: [], swatch: l.m.imageUrl, at: t }])) }]]; });
  /* vendor orders: the flow's (ppc) and, for the older sales orders, the ones placed by hand (bulk) */
  R.pt_vendorOrders = {};
  const hand = newest.filter(l => !l.mto && +at(l.age) < FROM && rnd() < 0.8);
  const vo = fill('pt_vendorOrders', [...groups(planned, 5).map(g => [g, 'ppc']), ...groups(hand, 5).map(g => [g, 'bulk'])], ([g, src]) => { g.forEach(l => { l.placed = true; }); const vid = nid('vpo'), t = at(Math.max(0, g[0].age - 1)), full = g.every(l => l.done);
    return [[vid, { id: vid, orderNo: `VPO-${++id}`, vendorName: g[0].printer.name, channel: 'Amazon', service: 'Block print', orderType: 'cut', status: full ? 'Received' : 'Placed', demandSource: src, orderDate: day(t), placedAt: iso(t), placedBy: who(), notes: '',
      lines: g.map(l => ({ lineId: nid('ln'), kind: 'cut', sku: l.sku, articleType: l.m.articleType, articleSubtype: l.m.subtype, color: l.m.color, size: l.m.size, brand: l.m.brand, qty: l.qty, fabric: l.m.fabric, deliveryDate: day(at(l.age - 9)), vendorDate: day(at(l.age - 10)), priority: 'P2', notes: '',
        ...(src === 'ppc' ? { flowKey: l.key, flowPart: l.key } : {}), forOrders: [{ orderNo: l.orderNo, qty: l.qty }], deliveries: l.done || l.stage >= 3 ? [{ qty: l.qty, at: iso(at(Math.max(0, l.age - 6))), by: 'made up printer', challan: `MU-${id}` }] : [] })) }]]; });
  /* an older order nobody gave to a printer is closed, but for a few: those are what Reserve is about (129 to 257 SKUs in December) */
  for (const [k, o] of Object.entries(R.pt_salesOrders)) { const ls = orders.get(k); if (+at(ls[0].age) < FROM && ls.some(l => !l.placed) && rnd() < 0.96) o.status = 'closed'; }
  const code = new Map(PRN.map(p => [p.name, p.code]));
  R.pt_vendorOrders = {}; for (const [k, o] of Object.entries(vo)) { const c = code.get(o.vendorName); (R.pt_vendorOrders[c] = R.pt_vendorOrders[c] || {})[k] = o; }

  fill('pt_shopProd', newest.filter(l => l.mto), l => [[`${l.orderNo}__${l.sku}`, { orderNo: l.orderNo, sku: l.sku, printer: l.printer.code, printed: l.done ? l.qty : 0, printedAt: l.done ? iso(at(Math.max(0, l.age - 5))) : '', remarks: '', at: iso(at(l.age)), by: who(),
    ...(l.done ? { handedAt: iso(at(Math.max(0, l.age - 9))), handedBy: who(), handLog: { h1: { at: iso(at(Math.max(0, l.age - 9))), pcs: l.qty, by: who() } } } : {}) }]]);
  fill('pt_customSkus', master.slice(0, 4000), m => { const sku = 'C' + m.sku; return [[sku, { sku, brand: m.brand, articleType: m.articleType, subtype: m.subtype, color: m.color, size: m.size, fabric: m.fabric, consumption: m.consumption, name: m.title, buyer: 'Made Up Buyer', addedAt: m.addedAt, addedBy: m.addedBy }]]; });
  fill('pt_fgiLedger', newest.filter(l => l.done && !l.mto), l => { const rid = nid('FGI'); return [[rid, { sku: l.sku, txnType: l.age <= 90 || id % 2 ? 'RECEIVE' : 'OPENING', qty: l.qty, orderNo: l.orderNo, date: day(at(l.recvAge || l.age)), createdAt: iso(at(l.recvAge || l.age)), createdBy: who(), receivedFrom: 'QC', confirmed: true, reversed: false, remarks: '' }]]; });
  fill('pt_fabInvLedger', Array.from({ length: 6000 }, (_, i) => i), i => { const rid = nid('fab'); return [[rid, { fabric: FAB[i % 4], state: i % 2 ? 'RFD' : 'PRINTED', txnType: i % 5 ? 'RFD_TO_PRINTER' : 'RECEIVE_RFD', qty: int(20, 400), unit: 'm', colour: COLORS[i % 6], vendor: PRN[i % 14].code, date: day(at(i % 120)), createdAt: iso(at(i % 120)), createdBy: who(), remarks: '' }]]; });
  fill('pt_masters', Array.from({ length: 900 }, (_, i) => i), i => [[`e${i}`, { code: `E${i}`, name: `Person ${i}`, desc: `Person ${i}`, category: 'Company Contractor', active: true, phone: '', addedAt: iso(at(300)) }]]);
  R.pt_masters = { vendor: Object.fromEntries(PRN.map(p => [p.code, { code: p.code, name: p.name, desc: p.name, category: 'Printer', active: true }])), employee: R.pt_masters };
  R.pt_vendorMap = Object.fromEntries(PRN.map(p => [p.code, { code: p.code, name: p.name }]));
  fill('pt_obDeleteReqs', newest, l => { const rid = nid('odr'); return [[rid, { id: rid, orderNo: l.orderNo, sku: l.sku, qty: l.qty, status: 'refused', why: 'made up', at: iso(at(l.age)), by: who() }]]; });
  fill('pt_fgiSettings', master, m => [[m.sku, { reorder: 20, remark: '' }]]);
  R.pt_amzListings = { list: master.map((m, i) => `${m.sku}\t${i % 9 ? 'Active' : 'Inactive'}\t${m.asin}\t${m.fnsku}`).join('\n').slice(0, REAL_MB.pt_amzListings * 1e6) };
  return R;
}

/* ================= the server's own parts, put together as src/standalone.ts does ================= */
async function wire(dir) {
  const src = p => import(new URL('../src/' + p, import.meta.url).href);
  /* what the server has loaded whatever is asked: its routes, saves, jobs and the web server (nothing of it is started) */
  await Promise.all(['routes/index.ts', 'saves/index.ts', 'jobs/index.ts', 'lib/http-server.ts', 'lib/pg.ts', 'lib/pg-queue.ts'].map(src));
  const [{ RegistersCache }, oa, ol, fl, pp, fg, qc, so, rs, { Copies }, { ReadLane }] = await Promise.all(['erp/registers-cache.ts', 'erp/order-alerts.ts', 'erp/order-lines.ts', 'erp/reads/flow.ts', 'erp/reads/ppc.ts',
    'erp/reads/finished-goods.ts', 'erp/reads/quality-control.ts', 'erp/reads/sales-orders.ts', 'erp/reads/reserve.ts', 'lib/copies.ts', 'lib/read-lane.ts'].map(src));
  /* the stand-in for the database link: the list arrives as bytes, becomes text, becomes records (as the pg package does it) */
  const query = async (t, p = []) => {
    if (t.includes('rt_changes')) return { rows: [{ a: { upto: 1000, ch: {} } }] };
    if (t.includes('rt_value') || t.includes('rt_build')) { const f = join(dir, p[0] + '.json'); return { rows: [{ now: 1000, u: 1000, v: existsSync(f) ? JSON.parse(readFileSync(f).toString('utf8')) : null }] }; }
    return { rows: [] };
  };
  const db = { withClient: work => work({ query, end: async () => {} }) };
  // the registers of a server with the six reads of the test server switched on (lib/erp-defaults.ts); finished goods needs no more than those
  const paths = [...new Set([...oa.SOURCES.map(s => s.path), 'pt_baseDone', ...oa.CONSOLE_SOURCES.map(s => s.path), ...fl.flowSources, ...qc.qualityControlPaths, ...so.salesOrdersSources, ...rs.reserveSources, ...pp.ppcSources, ...fg.finishedGoodsSources.map(s => s.path)])];
  const cache = new RegistersCache(db, paths), clock = { skew: 0 };
  const deps = { cache, page: () => ({ path: PAGE, sha: 'local' }), storage: {}, now: () => Date.now() + clock.skew };   // the clock can be put forward: "asked again later"
  const copies = new Copies(), kept = C => copies.keep(() => new C(deps));
  const lines = kept(ol.OrderLinesService), s = { flow: kept(fl.FlowReadService), ppc: kept(pp.PpcBoardService), qc: kept(qc.QualityControlService), so: kept(so.SalesOrdersService), rs: kept(rs.ReserveService), fg: kept(fg.FinishedGoodsService) };
  const reads = { 'order-lines': () => lines.book({ book: true, view: 'book' }), flow: () => s.flow.query({ view: 'ppc' }), ppc: () => s.ppc.query({}), 'quality-control': () => s.qc.query({ view: 'inbox' }),
    'sales-orders': () => s.so.query({}), reserve: () => s.rs.query({}), 'finished-goods': () => s.fg.query({}) };
  /* many questions, for the run "answers" */
  const many = [
    ...[{ view: 'book' }, { view: 'bookdone' }, { view: 'book', filters: { q: 'mu00', st: 'tocut' }, kpi: 'pendingMake' }].map(q => ['order-lines book', q, x => lines.book({ book: true, ...x })]),
    ...[{}, { sort: 'old', offset: 600 }, { filters: { src: 'AMZ' } }].map(q => ['order-lines', q, x => lines.query(x)]),
    ...['ppc', 'new', 'drfd', 'cut', 'raw', 'qcb', 'fabric', 'vendor', 'demand', 'fgin'].map(view => ['flow', { view }, x => s.flow.query(x)]), ['flow', { view: 'cut', q: 'indigo', filters: { age: '7' } }, x => s.flow.query(x)],
    ...[{}, { offset: 600 }, { tab: 'late' }, { tab: 'stuck' }, { tab: 'done' }, { stage: 'cut' }, { prn: 'Made Up Printer 3' }, { ch: 'Amazon', due: 'week' }, { q: 'mu0' }].map(q => ['ppc', q, x => s.ppc.query(x)]),
    ...[{}, { group: 'ready' }, { group: 'metres' }, { q: 'mu01' }].map(q => ['reserve', q, x => s.rs.query(x)]),
    ...[{}, { filters: { st: 'approved', ch: 'AMZ' } }, { filters: { q: 'mu00' } }].map(q => ['sales-orders', q, x => s.so.query(x)]), ['quality-control', { view: 'inbox' }, x => s.qc.query(x)], ['finished-goods', {}, x => s.fg.query(x)]];
  return { cache, clock, copies, reads, many, ReadLane };
}
const READ_NAMES = ['order-lines', 'flow', 'ppc', 'quality-control', 'sales-orders', 'reserve', 'finished-goods'];
const FOUR = ['order-lines', 'flow', 'ppc', 'quality-control'];   // the heaviest four

/* ================= one run, in its own process ================= */
const memNow = () => { const m = process.memoryUsage(); return { heap: mb(m.heapUsed), ext: mb(m.external), rss: mb(m.rss) }; };
/** Do `work` and say how high the memory went: before each clean-up (peak), and what was still in use after a full one (live). */
async function watched(work) {
  const p = new v8.GCProfiler(), before = memNow(), t0 = performance.now(); p.start();
  let out, error = ''; try { out = await work(); } catch (e) { error = String(e?.message || e).slice(0, 160); }
  const ms = Math.round(performance.now() - t0), after = memNow(), g = p.stop()?.statistics || [];
  const used = h => h.heapStatistics.usedHeapSize + h.heapStatistics.externalMemory, full = g.filter(x => /MarkSweep/i.test(x.gcType));
  return { out, error, ms, before, after, peak: Math.max(before.heap + before.ext, after.heap + after.ext, ...g.map(x => mb(used(x.beforeGC)))), live: full.length ? Math.max(...full.map(x => mb(used(x.afterGC)))) : null,
    gcMs: Math.round(g.reduce((s, x) => s + x.cost, 0) / 1000), fullGcs: full.length };
}
/** The answer as the web server sends it: text, then zipped. */
const answer = r => { const t = JSON.stringify(r); return { ok: !!r?.ok, error: r?.error, stale: r?.stale, total: r?.total, rows: r?.rows?.length, bytes: Buffer.byteLength(t), zipped: gzipSync(t).length }; };
const say = o => process.stdout.write(JSON.stringify(o) + '\n');

async function child({ run, dir }) {
  const w = await wire(dir), gc = () => { global.gc(); global.gc(); }, asked = name => watched(async () => answer(await w.reads[name]()));
  const line = (step, r) => say({ step, ms: r.ms, gcMs: r.gcMs, fullGcs: r.fullGcs, before: r.before, peak: r.peak, live: r.live, after: r.after, answer: r.out, error: r.error || undefined });
  gc(); say({ step: 'rest', heapMax: mb(v8.getHeapStatistics().heap_size_limit), after: memNow() });
  if (READ_NAMES.includes(run)) {
    const load = await watched(async () => { const f = await w.cache.refresh(); if (f.length) throw new Error('not read: ' + f.join(', ')); });
    gc(); load.after = memNow(); line('registers', load);
    const a = await asked(run); gc(); a.after = memNow(); line('first', a);
    w.clock.skew = 60_000; const b = await asked(run); gc(); b.after = memNow(); line('again', b);   // a minute later: worked out anew beside the old copy
  } else if (run === 'answers') {
    /* a fingerprint of each answer: run it before and after a change of a read, the same day; the two lists must be the same */
    for (let round = 1; round <= 2; round++) { for (const [n, q, ask] of w.many) { const r = await ask(q);
      say({ print: `${round} ${n} ${JSON.stringify(q)}: ${r.ok ? r.total : r.error} ${createHash('sha256').update(JSON.stringify({ ...r, at: 0 })).digest('hex').slice(0, 12)}` }); } w.clock.skew += 60_000; }
  } else if (run === 'steps') {
    /* where the memory of the order lines goes, step by step (what stays after a clean-up) */
    const src = p => import(new URL('../src/' + p, import.meta.url).href), oa = await src('erp/order-alerts.ts'), pc = await src('erp/page-code.ts');
    let was = 0; const step = name => { gc(); const m = memNow(), n = m.heap + m.ext; say({ step: `${name}: +${(n - was).toFixed(1)}`, after: m }); was = n; };
    step('server at rest'); for (const p of w.cache.regs) { await w.cache.refreshOne(p, 60_000).then(s => { if (s.mode === 'failed') throw new Error(p + ': ' + s.error); }); } step('registers');
    const app = pc.loadPage(PAGE, { storage: {} }); step('the page code');
    const data = { ...w.cache.data }; data.pt_baseData = oa.mergeBase(data.pt_baseData, data.pt_baseDone); step('mergeBase');
    for (const s of [...oa.SOURCES, ...oa.CONSOLE_SOURCES]) { s.put(app, data[s.path] ?? null); step('put ' + s.path); }
    const lines = app.call('ordLines'); step(`ordLines (${lines.length} lines)`);
  } else if (run === 'together') {
    // as this morning, before there was a line: all four at the same moment
    const r = await watched(() => Promise.all(FOUR.map(async n => answer(await w.reads[n]())))); line('four together, no line', { ...r, out: r.out?.map(x => x.total) });
  } else {
    /* as the server does it now: no clean-up by hand, the line with its own rule for "nearly full" (or without that rule: all-noguard) */
    const log = [], lane = new w.ReadLane({ log: x => { if (x.warn) log.push(x); }, letGo: () => w.copies.letGo(), ...(run.endsWith('-noguard') ? { full: () => false } : {}) });
    const ask = (n, who) => lane.run(n, who, async () => answer(await w.reads[n]()));
    if (run.startsWith('four')) { const r = await watched(() => Promise.allSettled(FOUR.map((n, i) => ask(n, 'person' + i)))); line('four at once, through the line', { ...r, out: r.out?.map((x, i) => FOUR[i] + ': ' + (x.status === 'fulfilled' ? x.value.total : x.reason.name)) }); }
    else for (let round = 1; round <= 2; round++) { for (const n of READ_NAMES) {
      let r = await watched(() => ask(n, 'person')), tries = 0;
      line(`${n} (round ${round})`, r);
      /* told "busy": how long until there is room again, when nothing else happens on the server? */
      while (r.error && tries < 4) { await new Promise(ok => setTimeout(ok, [1000, 3000, 6000, 15000][tries])); tries++; r = await watched(() => ask(n, 'person')); line(`${n} (round ${round}, asked again ${tries})`, r); }
    } w.clock.skew += 60_000; }
    if (log.length) say({ step: 'said by the line', log });
  }
  gc(); say({ step: 'end', after: memNow(), rssPeak: mb(process.resourceUsage().maxRSS * 1024), line: undefined });
}

/* ================= all the runs ================= */
/** What Node most likely picks for a container: half its memory for old objects, and a little for new ones. */
const heapFor = box => Math.round(box / 2) + 5;

function parent(args) {
  const opt = k => (args.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1] || '';
  const boxes = opt('box') ? opt('box').split(',').map(Number) : [384, 256], heaps = opt('heap') ? opt('heap').split(',').map(h => ({ box: 0, heap: Number(h) })) : opt('old') ? opt('old').split(',').map(h => ({ box: 0, heap: Number(h) })) : boxes.map(box => ({ box, heap: heapFor(box) }));
  if (heaps.some(h => !(h.heap >= 40 && h.heap <= 4000))) { console.error('The sizes must be numbers of MB, e.g. --box=384 or --heap=300.'); process.exit(1); }
  const RUNS = [...READ_NAMES, 'all', 'all-noguard', 'four', 'four-noguard', 'together'], runs = opt('only') ? opt('only').split(',') : RUNS;
  if (runs.some(r => !RUNS.includes(r) && !['steps', 'answers'].includes(r))) { console.error('Runs: ' + RUNS.join(', ')); process.exit(1); }
  if (!existsSync(PAGE)) { console.error('The built page is not there: ' + PAGE); process.exit(1); }
  let dir; try { dir = mkdtempSync(join(tmpdir(), 'read-memory-')); } catch { dir = fileURLToPath(new URL('./.read-memory-tmp', import.meta.url)); mkdirSync(dir, { recursive: true }); }
  let bad = 0;
  try {
    const R = makeRegisters(), sizes = [];
    for (const [k, v] of Object.entries(R)) { const t = JSON.stringify(v); writeFileSync(join(dir, k + '.json'), t); sizes.push(`${k.slice(3)} ${(Buffer.byteLength(t) / 1e6).toFixed(2)}${REAL_MB[k] ? '/' + REAL_MB[k] : ''} (${Object.keys(v).length})`); }
    console.log(`Node ${process.version} on ${process.platform}. Made-up registers, MB made / MB real (entries): ${sizes.join(', ')}`);
    const start = (run, heap) => spawnSync(process.execPath, ['--expose-gc', `--max-${opt('old') ? 'old-space' : 'heap'}-size=${heap}`, SELF, '--child', JSON.stringify({ run, dir })], { encoding: 'utf8', maxBuffer: 64 * MB, timeout: 900_000 });
    if (args.includes('--find')) {
      /* the smallest heap limit a run survives, to 10 MB: halved between 90 (the registers alone need that) and 1,400 */
      console.log('\nThe smallest heap limit (MB) each run comes to its end with, and the rss peak (Windows) at that limit:');
      for (const run of runs) {
        let low = 9, high = 140, rss = '';
        while (high - low > 1) { const mid = (low + high) >> 1, c = start(run, mid * 10);
          if (c.status === 0) { high = mid; rss = (/"rssPeak":([\d.]+)/.exec(c.stdout) || [])[1]; } else low = mid; }
        console.log(`  ${run}: ${rss ? high * 10 + ' (rss peak ' + rss + ')' : 'over 1,400'}`);
      }
      return;
    }
    for (const { box, heap } of heaps) {
      console.log(`\n=== ${box ? `container ${box} MB, so Node's heap limit is about ${heap} MB` : `heap limit ${heap} MB`} ===\nMB: heap+external. peak = the most before a clean-up, live = in use after a full one`);
      for (const run of runs) {
        const c = start(run, heap);
        console.log(`\n[${run}]`);
        for (const l of String(c.stdout || '').split('\n').filter(x => x.startsWith('{'))) {
          const o = JSON.parse(l), m = x => (x ? `${(x.heap + x.ext).toFixed(0)} (rss ${x.rss.toFixed(0)})` : '-'), a = o.answer;
          if (o.print) { console.log('  ' + o.print); continue; }
          if (o.log) { o.log.forEach(x => console.log('  line says: ' + JSON.stringify(x))); continue; }
          console.log(`  ${o.step}: ` + [o.heapMax && `limit ${o.heapMax}`, o.before && `before ${m(o.before)}`, o.peak && `peak ${o.peak.toFixed(0)}`, o.live && `live ${o.live.toFixed(0)}`, `after ${m(o.after)}`, o.rssPeak && `rss peak ${o.rssPeak.toFixed(0)}`, o.ms && `${o.ms} ms (clean-up ${o.gcMs} ms, ${o.fullGcs} full)`,
            a && (Array.isArray(a) ? 'answers ' + a.join(', ') : a.ok ? `answer ${a.bytes} B, zipped ${a.zipped} B, ${a.rows} of ${a.total} rows${a.stale ? ' STALE: ' + a.stale : ''}` : 'REFUSED: ' + a.error), o.error && 'ERROR: ' + o.error].filter(Boolean).join(' | '));
          if (a && !Array.isArray(a) && (!a.ok || !a.total)) bad++;                 // no rows prove nothing
        }
        if (c.status !== 0) { bad++; const e = String(c.stderr || ''); console.log(`  STOPPED (code ${c.status}${c.signal ? ', ' + c.signal : ''}): ` + ((/FATAL ERROR: .*/.exec(e) || [])[0] || c.error?.message || e.trim().split('\n').slice(-6).join(' / ')).slice(0, 600)); }
      }
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  console.log(bad ? `\n${bad} thing(s) to look at: a run that stopped, or a read with no rows.` : '\nEvery run came to its end and every read had rows.');
}

const at = process.argv.indexOf('--child');
if (at > 0) await child(JSON.parse(process.argv[at + 1])); else parent(process.argv.slice(2));
