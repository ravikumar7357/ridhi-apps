/* CLOTH GOES ONLY WHERE AN ORDER SAYS WHAT TO PRINT, AND NOTHING THAT HAS MOVED IS DELETED (Ravi, 18 Dec: "the printer order and
 * challan only should be made of the orders that are in the sales order"; "Build both guards").
 *   The challan check (flow/flow-challan-guard.js): a line goes on an RFD challan only when its order and SKU are on a live sales
 *   order and the printer has an open order line for it; otherwise the whole challan is refused, naming each line and who fixes it.
 *   Switch chGuard off, or a test order: no check at all.
 *   The safe delete (vendors/orders/change-remove.js): a vendor order with a delivery, cloth sent on a challan, goods the printer
 *   recorded as sent, or a rejection is not deleted; the delete reads the order fresh, keeps a recycle-bin copy, and stops if it
 *   changed in between.
 * Loads the real files with an in-memory database. Made-up printers, orders and SKUs only.
 *   node tests/challan-guard-test.js
 *   GUARD_FILE / CR_FILE / CH_FILE / AD_FILE=<broken copy of that file> node tests/challan-guard-test.js   (must FAIL: the teeth run) */
const fs = require('fs'), vm = require('vm'), path = require('path');
const APP = path.join(__dirname, '..', 'src', 'app');
const read = (env, rel) => fs.readFileSync(process.env[env] ? path.resolve(process.env[env]) : path.join(APP, rel), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (info ? ' -- ' + info : '')); } };

/* the real ruffle-part rule from the print-order file, so the check reads vendor order lines the way the app does */
const PO = read('PO_FILE', 'flow/flow-printorder.js');
const partKeySrc = PO.match(/function flowVoPartKey\(part\) \{[\s\S]*?\n\}/)[0];
/* the real switch rule (on unless switched off) from the challan file */
const switchSrc = read('CH_FILE', 'flow/flow-challan.js').match(/function flowSwitchOn\(name\) \{[\s\S]*?\n\}/)[0];
const ptList = raw => (!raw ? [] : Array.isArray(raw) ? raw.filter(v => v != null) : Object.keys(raw).map(k => Object.assign({ _key: k }, raw[k])));

const key = (o, s) => `${o}__${s}`;
const P1 = { code: 'P1', name: 'Bagru Prints' };
const salesOrder = (no, skus, extra) => Object.assign({ orderNo: no, lines: skus.map(sku => ({ sku, qty: 1 })) }, extra);
const vendorOrder = (id, lines, extra) => Object.assign({ id, orderNo: id, vendorCode: 'P1', lines }, extra);
const chLine = (orderNo, sku, extra) => Object.assign({ key: key(orderNo, sku), orderNo, sku, pcs: 1, metres: 2.8 }, extra);
const challan = lines => ({ no: '', vendor: P1, lines });

/* ---- the challan check ---- */
function guardWorld(switchOn, db) {
  const reads = [];
  const ctx = {
    console, localStorage: { getItem: k => (k === 'chGuard' ? (switchOn ? '1' : '0') : null) }, nf: n => String(n), ptList, obUC: s => String(s == null ? '' : s).trim().toUpperCase(),
    ptGet: async p => { reads.push(p); return db[p] === undefined ? null : JSON.parse(JSON.stringify(db[p])); },
    ptGetFresh: async p => { reads.push('fresh:' + p); if (db.failFresh) throw new Error('offline'); return db[p] === undefined ? null : JSON.parse(JSON.stringify(db[p])); },
    FLOW_RUF: '~ruffle',
  };
  vm.createContext(ctx);
  vm.runInContext(partKeySrc + '\n' + switchSrc + '\n' + read('GUARD_FILE', 'flow/flow-challan-guard.js')
    + '\n;globalThis.__X = { flowChGuard, flowChGuardMisses, flowVoLineKeys };', ctx);
  return { X: ctx.__X, reads };
}
const goodDb = () => ({
  'pt_salesOrders/SHP-1': salesOrder('SHP-1', ['RTC-165-90']),
  'pt_salesOrders/SHP-2': salesOrder('SHP-2', ['AAA', 'BBB']),
  'pt_vendorOrders/P1': {
    vpo_1: vendorOrder('VPO-1', [{ sku: 'RTC165-90', flowPart: `${key('SHP-1', 'RTC-165-90')}|body` }]),
    vpo_2: vendorOrder('VPO-2', [{ sku: 'AAA', flowKey: key('SHP-2', 'AAA') }, { sku: 'BBB', flowPart: `${key('SHP-2', 'BBB')}|body+${key('SHP-2', 'BBB')}|ruffle` }]),
  },
});

(async () => {
  console.log('\n== The challan check: every line on its sales order and on the printer\'s list ==');
  {
    const w = guardWorld(true, goodDb());
    const ch = challan([chLine('SHP-1', 'RTC-165-90'), chLine('SHP-2', 'AAA'), chLine('SHP-2', 'BBB'), chLine('SHP-2', 'BBB', { ruffleOnly: true })]);
    const said = await w.X.flowChGuard(ch, 'P1', { isTest: false });
    ok('lines on their sales order and on the printer\'s open orders go (flowKey, flowPart, ruffle part)', said === '', said);
    ok('each sales order is read once, the printer\'s orders read fresh', w.reads.filter(p => p === 'pt_salesOrders/SHP-2').length === 1 && w.reads.includes('fresh:pt_vendorOrders/P1'), w.reads.join());
  }
  {
    const db = goodDb(); db['pt_vendorOrders/P1'].vpo_3 = vendorOrder('VPO-3', [{ sku: 'RTC165-90', flowKey: key('SHP-1', 'RTC165-90') }]);
    const said = await guardWorld(true, db).X.flowChGuard(challan([chLine('SHP-1', 'RTC165-90')]), 'P1', {});   // Order Book says RTC165-90, sales order RTC-165-90
    ok('the same SKU written with or without a dash counts as the same (RTC-165 = RTC165)', said === '', said);
  }
  {
    const db = goodDb(); delete db['pt_salesOrders/SHP-1'];
    const said = await guardWorld(true, db).X.flowChGuard(challan([chLine('SHP-1', 'RTC-165-90'), chLine('SHP-2', 'AAA')]), 'P1', {});
    ok('no sales order: refused, naming the order and SKU', /^Not sent/.test(said) && /SHP-1 RTC-165-90: no sales order/.test(said) && !/SHP-2/.test(said), said);
  }
  {
    const db = goodDb(); db['pt_salesOrders/SHP-1'].status = 'Cancelled';
    const said = await guardWorld(true, db).X.flowChGuard(challan([chLine('SHP-1', 'RTC-165-90')]), 'P1', {});
    ok('a cancelled sales order counts as none', /SHP-1 RTC-165-90: no sales order/.test(said), said);
  }
  {
    const said = await guardWorld(true, goodDb()).X.flowChGuard(challan([chLine('SHP-1', 'RCNE05-12')]), 'P1', {});
    ok('a SKU not on its sales order is refused (the SHP-RBP7728 case)', /RCNE05-12: this SKU is not on its sales order/.test(said), said);
  }
  {
    const db = goodDb(); db['pt_salesOrders/SHP-3'] = salesOrder('SHP-3', ['CCC']);
    const said = await guardWorld(true, db).X.flowChGuard(challan([chLine('SHP-3', 'CCC')]), 'P1', {});
    ok('on the sales order but the printer has no order for it: refused, PPC makes the print order', /SHP-3 CCC: Bagru Prints has no open order for it — PPC makes the print order first/.test(said), said);
  }
  {
    const db = goodDb(); db['pt_vendorOrders/P1'].vpo_2.status = 'Cancelled';
    const said = await guardWorld(true, db).X.flowChGuard(challan([chLine('SHP-2', 'AAA')]), 'P1', {});
    ok('a cancelled vendor order does not count', /SHP-2 AAA: Bagru Prints has no open order/.test(said), said);
  }
  {
    const db = goodDb(); db['pt_vendorOrders/P1'].vpo_2.lines[0].cancelled = true;
    const said = await guardWorld(true, db).X.flowChGuard(challan([chLine('SHP-2', 'AAA')]), 'P1', {});
    ok('a cancelled line on a live vendor order does not count', /SHP-2 AAA: Bagru Prints has no open order/.test(said), said);
  }
  {
    const db = goodDb(); db['pt_vendorOrders/P1'] = { vpo_2: vendorOrder('VPO-2', [{ sku: 'BBB', flowPart: `${key('SHP-2', 'BBB')}|body` }]) };
    const said = await guardWorld(true, db).X.flowChGuard(challan([chLine('SHP-2', 'BBB', { ruffleOnly: true })]), 'P1', {});
    ok('ruffle cloth needs the printer\'s ruffle part, not just the body', /SHP-2 BBB: Bagru Prints has no open order/.test(said), said);
  }
  {
    const db = goodDb(); db.failFresh = true;
    const said = await guardWorld(true, db).X.flowChGuard(challan([chLine('SHP-2', 'AAA')]), 'P1', {});
    ok('the printer\'s orders cannot be read: nothing is sent, and it says so', /Could not check .* nothing was sent/.test(said), said);
  }
  {
    const db = {};
    const lines = Array.from({ length: 9 }, (_, i) => chLine('SHP-9' + i, 'X' + i));
    const said = await guardWorld(true, db).X.flowChGuard(challan(lines), 'P1', {});
    ok('a long refusal names six lines and counts the rest', (said.match(/no sales order/g) || []).length === 6 && /and 3 more line\(s\)/.test(said), said);
  }
  {
    const w = guardWorld(false, {});
    const said = await w.X.flowChGuard(challan([chLine('SHP-1', 'NOPE')]), 'P1', {});
    ok('SWITCH OFF: no check, nothing read', said === '' && w.reads.length === 0, said);
  }
  {
    const w = guardWorld(true, {});
    const said = await w.X.flowChGuard(challan([chLine('SHP-1', 'NOPE')]), 'P1', { isTest: true });
    ok('a test order\'s challan is not checked', said === '' && w.reads.length === 0, said);
  }
  {
    const CH = read('CH_FILE', 'flow/flow-challan.js');
    const write = CH.slice(CH.indexOf('async function flowChallanWrite('), CH.indexOf('how.claimedNo = no;'));
    ok('every challan save asks the check before a number is claimed', /await flowChGuard\(ch, v\.code, how\)/.test(write) && write.indexOf('flowChGuard') < write.indexOf('flowClaim('));
  }

  /* ---- the safe delete ---- */
  console.log('\n== An order placed by hand on the Vendor Portal: checked only against the printer\'s list (Ravi, 18 Dec) ==');
  {
    /* the Vendor orders chip of Send to printers: lines marked vo, key vo|<order id>|<line id>, the order number is the VPO number */
    const voLine = (orderId, lineRef, extra) => Object.assign({ key: `vo|${orderId}|${lineRef}`, vo: true, orderNo: 'VPO-261218-7OD', sku: 'RBPSF327-V-112', pcs: 0, metres: 40 }, extra);
    const handDb = extra => Object.assign(goodDb(), { 'pt_vendorOrders/P1': Object.assign({}, goodDb()['pt_vendorOrders/P1'],
      { vpo_hand: vendorOrder('VPO-261218-7OD', [{ lineId: 'L1', sku: 'RBPSF327-V-112' }, { lineId: 'L2', sku: 'RBPSF12-V-112', cancelled: true }, { sku: 'RBPSF5-V-112' }], extra) }) });
    const w = guardWorld(true, handDb());
    const said = await w.X.flowChGuard(challan([voLine('vpo_hand', 'L1'), voLine('vpo_hand', 'rbpsf5-v-112', { sku: 'RBPSF5-V-112' }), chLine('SHP-1', 'RTC-165-90')]), 'P1', {});
    ok('a hand-placed order open on the printer\'s list goes, with no sales order (line by id, or by SKU when it has none)', said === '', said);
    ok('…and no sales order is looked up for it', !w.reads.some(p => /VPO-261218-7OD/.test(p)), w.reads.join());
    const cut = await guardWorld(true, handDb()).X.flowChGuard(challan([voLine('vpo_hand', 'L2', { sku: 'RBPSF12-V-112' })]), 'P1', {});
    ok('a cancelled line of it: refused, saying to check the order on the Vendor Portal', /VPO-261218-7OD RBPSF12-V-112: this order is not open on Bagru Prints's list/.test(cut), cut);
    const gone = await guardWorld(true, handDb({ status: 'Cancelled' })).X.flowChGuard(challan([voLine('vpo_hand', 'L1')]), 'P1', {});
    ok('the whole order cancelled: refused', /not open on/.test(gone), gone);
    const other = await guardWorld(true, handDb()).X.flowChGuard(challan([voLine('vpo_other', 'L1')]), 'P1', {});
    ok('an order that is not this printer\'s: refused', /not open on/.test(other), other);
    const fake = await guardWorld(true, handDb()).X.flowChGuard(challan([chLine('VPO-261218-7OD', 'RBPSF327-V-112')]), 'P1', {});
    ok('a line not marked as a vendor-portal order still needs its sales order', /no sales order/.test(fake), fake);
  }

  console.log('\n== A vendor order is deleted only while nothing has moved on it ==');
  const CR = read('CR_FILE', 'vendors/orders/change-remove.js');
  const crPart = CR.slice(CR.indexOf('/** Every delivery recorded against an order'), CR.indexOf('/** The ticked orders, deleted together'));
  function deleteWorld(db, rows, chIndex) {
    const w = { db, cas: [], drawn: 0 };
    const ctx = {
      console, ME: { admin: true, email: 'office@test' }, nf: n => String(n), FLOW_RUF: '~ruffle',
      voLines: o => (Array.isArray(o.lines) ? o.lines : Object.values(o.lines || {})).filter(Boolean),
      voDels: l => (Array.isArray(l.deliveries) ? l.deliveries : Object.values((l && l.deliveries) || {})).filter(Boolean),
      VO: { rows }, VO_PICKED: new Set(), renderVo() { w.drawn++; },
      auditTrash: async (paths, why) => { w.trash = (w.trash || []).concat(paths.map(p => ({ p, v: db[p], why }))); return paths.length; },
      FLOW: { ch: chIndex ? { x: 1 } : null }, flowChIndex: () => chIndex || {},
      ptGetFresh: async p => (db[p] === undefined ? null : JSON.parse(JSON.stringify(db[p]))),
      ptCas: async (p, expect, next) => {
        w.cas.push(p); if (w.beforeCas) { const f = w.beforeCas; w.beforeCas = null; f(); }
        if (JSON.stringify(db[p] === undefined ? null : db[p]) !== JSON.stringify(expect == null ? null : expect)) return 'changed';
        if (next == null) delete db[p]; else db[p] = next; return '';
      },
    };
    vm.createContext(ctx);
    vm.runInContext(partKeySrc + '\n' + switchSrc + '\n' + read('GUARD_FILE', 'flow/flow-challan-guard.js') + '\n' + crPart
      + '\n;globalThis.__X = { voDelete, voDeleteBlocker };', ctx);
    w.X = ctx.__X; w.ctx = ctx;
    return w;
  }
  const PATH = 'pt_vendorOrders/P1/vpo_9';
  const fresh = extra => Object.assign({ orderNo: 'VPO-9', lines: [{ sku: 'AAA', flowKey: key('SHP-2', 'AAA') }] }, extra);
  const listed = extra => Object.assign({ id: 'vpo_9', vendorCode: 'P1' }, fresh(extra));
  const tryDelete = async (extra, chIndex) => {
    const w = deleteWorld({ [PATH]: fresh(extra) }, [listed(extra)], chIndex);
    return { w, said: await w.X.voDelete('P1/vpo_9') };
  };
  {
    const { w, said } = await tryDelete({});
    ok('nothing has moved: deleted, from the database and the list', said === '' && !(PATH in w.db) && w.ctx.VO.rows.length === 0, said);
    ok('…and the order was copied to the recycle bin first, so the delete can be traced and undone', (w.trash || []).length === 1 && w.trash[0].p === PATH && w.trash[0].v && w.trash[0].v.orderNo === 'VPO-9', JSON.stringify(w.trash));
  }
  {
    const { w, said } = await tryDelete({ flowProg: { given: 3, challans: [{ no: 'RFD-202612-001' }] } });
    ok('cloth given on a challan: refused, naming the challan, Cancel offered', /cannot be deleted: cloth has gone to the printer for it on challan RFD-202612-001\. Cancel it instead/.test(said) && PATH in w.db, said);
  }
  {
    const { w, said } = await tryDelete({}, { [key('SHP-2', 'AAA')]: { no: 'RFD-202612-002' } });
    ok('cloth on a challan the order\'s progress does not show yet: still refused', /on challan RFD-202612-002/.test(said) && PATH in w.db, said);
  }
  {
    const { w, said } = await tryDelete({ vSent: { b1: { qty: 4, at: '2026-12-11' } } });
    ok('the printer recorded Vendor sent: refused (the Choudhary RTC75 case)', /the printer has recorded goods as sent on it/.test(said) && PATH in w.db, said);
  }
  {
    const { said } = await tryDelete({ vSent: { b1: { qty: 4, removed: { at: '2026-12-11' } } } });
    ok('a Vendor sent entry the printer took back does not block', said === '', said);
  }
  {
    const { w, said } = await tryDelete({ vRej: { r1: { qty: 1 } } });
    ok('goods rejected: refused', /goods from it have been rejected/.test(said) && PATH in w.db, said);
  }
  {
    const { w, said } = await tryDelete({ lines: [{ sku: 'AAA', deliveries: [{ qty: 2 }] }] });
    ok('a delivery recorded: refused as before', /1 delivery\(ies\) are recorded against it/.test(said) && PATH in w.db, said);
  }
  {
    const w = deleteWorld({ [PATH]: fresh({ vSent: { b1: { qty: 4 } } }) }, [listed({})]);
    const said = await w.X.voDelete('P1/vpo_9');
    ok('the screen\'s copy is old but the printer has just sent: the fresh read refuses', /recorded goods as sent/.test(said) && PATH in w.db && w.cas.length === 0, said);
  }
  {
    const w = deleteWorld({ [PATH]: fresh({}) }, [listed({})]);
    w.beforeCas = () => { w.db[PATH] = fresh({ vSent: { b1: { qty: 4 } } }); };   // the printer presses at the same moment
    const said = await w.X.voDelete('P1/vpo_9');
    ok('the printer records Vendor sent at the same moment: not deleted, asked to refresh', /changed just now/.test(said) && PATH in w.db && w.ctx.VO.rows.length === 1, said);
  }
  {
    const w = deleteWorld({ [PATH]: fresh({}) }, [listed({})]); w.ctx.ME.admin = false;
    const said = await w.X.voDelete('P1/vpo_9');
    ok('only an admin may delete', /Only an admin/.test(said) && PATH in w.db, said);
  }
  {
    const AD = read('AD_FILE', 'vendors/orders/accept-delivery.js');
    ok('the Edit order window offers Delete only when nothing has moved', /stopDelete = voDeleteBlocker\(o\)/.test(AD) && /onDelete: \(ME\.admin && !stopDelete\)/.test(AD));
    ok('the ticked-orders delete uses the same rule and the fresh delete', /rows\.filter\(o => voDeleteBlocker\(o\)\)/.test(CR) && /await voDeleteOne\(o\.vendorCode, o\.id\)/.test(CR));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL threw ' + (e.stack || e)); process.exit(1); });
