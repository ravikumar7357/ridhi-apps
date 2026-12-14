/* FBA ON THE WAY: stages after shipped + the weekly strip (14 Dec 2026).
 *   node tests/fba-onway-test.js      (teeth/teeth-fba-onway.js runs it against broken copies; FBO_SRC points at one) */
const fs = require('fs'), path = require('path');
const SRC = process.env.FBO_SRC || path.join(__dirname, '../src/app/inventory/fba-onway.js');
const read = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const helpers = read(path.join(__dirname, '../src/app/core/helpers.js'));
const dispatch = read(path.join(__dirname, '../src/app/inventory/fba-dispatch.js'));
const fbaLegacySrc = dispatch.match(/const fbaLegacy = .*\n/)[0];
const fbaStateSrc = dispatch.match(/function fbaState\(r\) \{[\s\S]*?\n\}\n/)[0];

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL: ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); } };

/** The page the module runs in: the real date helpers and fbaState, and stand-ins for the rest. */
function page(o = {}) {
  const els = {}, writes = [];
  const el = id => els[id] = els[id] || { id, innerHTML: '', textContent: '', className: '', classList: { toggle(c, on) { this.hidden = c === 'hide' ? !!on : this.hidden; }, hidden: false }, addEventListener(t, f) { this.handler = f; } };
  const ctx = {
    $: el, esc: s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    nf: v => String(v), pdIso: d => { const m = String(d || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; },
    fgiNum: v => Number(v) || 0, fgiRowId: r => r._id, FBLV_LANE_NAMES: { air: 'Air', sea: 'Sea', awd: 'AWD' },
    FBV_NO_ACCOUNT: 'none', fbvAccountOf: r => ({ 'Ridhi FBA': 'SP', 'CPC FBA': 'CPC' }[r.issuedFor] || 'none'),
    fbvLanesOf: r => [({ air: 'Air', sea: 'Sea', awd: 'AWD' })[r.fbaLane] || '—'],
    fbvOn: () => false, ME: { email: 'fba@test' }, fbaCan: () => o.can !== false,
    localStorage: o.store ? { getItem: k => (k in o.store ? o.store[k] : null), setItem: (k, v) => { o.store[k] = String(v); }, removeItem: k => { delete o.store[k]; } }
      : { getItem: k => (k === 'fbaOnway' && o.on !== false ? '1' : null) },
    window: o.site ? { __TEST_ERP: { mode: o.site } } : {},
    FGI: { rows: o.rows || [], err: '' }, fbaAll: () => ctx.FGI.rows.filter(r => r.txnType === 'FBA'),
    ptPatch: async w => { if (o.fail) throw new Error('no signal'); if (o.slow) await o.slow(); writes.push(w); },
    console: { warn() {}, log() {} },
  };
  const names = Object.keys(ctx);
  const code = helpers + '\n' + fbaLegacySrc + '\n' + fbaStateSrc + '\n' + read(SRC).replace(/^const FBO_LANE_DAYS/m, 'const FBO_LANE_DAYS')
    + '\nreturn { fboOn, fboSaveFlag, fboShipDayOf, fboLaneOf, fboDueOn, fboLateDays, fboShipments, fboStageWrites, fboMondayOf, fboWeeks, fboChangeWords, fboRender, fboChange, get FBO() { return FBO; } };';
  const api = new Function(...names, code)(...names.map(n => ctx[n]));
  return Object.assign(api, { ctx, writes, el });
}
const ship = (id, sku, qty, acct, shipment, day, extra) => Object.assign({ _id: id, txnType: 'FBA', sku, qty, issuedFor: acct, fbaAcceptedAt: '2026-12-01T00:00:00Z',
  fbaShippedAt: day + 'T05:00:00Z', fbaShipment: shipment, fbaShipDate: day.split('-').reverse().join('/'), fbaLane: 'air' }, extra);
const TODAY = '2026-12-14';   // a Monday

/* ---- due day and late ---- */
{ const p = page();
  ok('Air is due in 15 days', p.fboDueOn('2026-12-01', 'Air') === '2026-12-16');
  ok('Sea is due in 80 days', p.fboDueOn('2026-12-01', 'Sea') === '2027-02-19');
  ok('AWD has no due day yet', p.fboDueOn('2026-12-01', 'AWD') === '');
  ok('unknown lane has no due day', p.fboDueOn('2026-12-01', '') === '');
  ok('unknown ship day has no due day', p.fboDueOn('', 'Air') === '');
  ok('late counts the days past due', p.fboLateDays('2026-12-10', 'In transit', TODAY) === 4);
  ok('due today is not late', p.fboLateDays(TODAY, 'Shipped', TODAY) === 0);
  ok('before due is not late', p.fboLateDays('2026-12-20', 'Shipped', TODAY) === 0);
  ok('delivered is never late', p.fboLateDays('2026-12-01', 'Delivered', TODAY) === 0);
  ok('no due day is never late', p.fboLateDays('', 'Shipped', TODAY) === 0);
}
/* ---- weeks start on Monday ---- */
{ const p = page();
  ok('Monday is its own week start', p.fboMondayOf('2026-12-14') === '2026-12-14');
  ok('Sunday belongs to the week before', p.fboMondayOf('2026-12-13') === '2026-12-07');
  ok('Wednesday', p.fboMondayOf('2026-12-16') === '2026-12-14');
}
/* ---- shipments ---- */
{ const rows = [
    ship('a1', 'S1', 10, 'Ridhi FBA', 'FBA-1', '2026-11-27', { fbaStage: 'In transit' }),
    ship('a2', 'S2', 5, 'Ridhi FBA', 'FBA-1', '2026-11-27', { fbaStage: 'In transit' }),
    ship('b1', 'S3', 7, 'CPC FBA', 'FBA-2', '2026-12-10', { fbaLane: 'sea' }),
    ship('c1', 'S4', 4, 'CPC FBA', 'FBA-3', '2026-12-01', { fbaLane: 'awd' }),
    ship('d1', 'S5', 6, 'Ridhi FBA', 'FBA-4', '2026-11-01', { fbaStage: 'Delivered' }),
    ship('e1', 'S6', 3, 'Ridhi FBA', 'FBA-5', '2026-12-05', { fbaReturned: 3 }),
    { _id: 'w1', txnType: 'FBA', sku: 'S7', qty: 9, issuedFor: 'Ridhi FBA', fbaAcceptedAt: '2026-12-01T00:00:00Z' },
    ship('f1', 'S8', 2, 'Ridhi FBA', '', '2026-12-09', { _id: 'f1' }) ];
  const p = page({ rows }), s = p.fboShipments(rows, new Map(), TODAY), by = k => s.find(o => o.key === k);
  ok('movements of one shipment id are one shipment', by('FBA-1') && by('FBA-1').pcs === 15 && by('FBA-1').skus === 2 && by('FBA-1').ids.length === 2, by('FBA-1'));
  ok('Air shipment of 27 Nov is late by 12 − 0 days (due 12 Dec, today 14 Dec = 2)', by('FBA-1').dueOn === '2026-12-12' && by('FBA-1').late === 2, by('FBA-1'));
  ok('stage is the one stored', by('FBA-1').stage === 'In transit');
  ok('no stored stage means Shipped', by('FBA-2').stage === 'Shipped');
  ok('Sea due is 80 days out and not late', by('FBA-2').dueOn === '2027-02-28' && by('FBA-2').late === 0, by('FBA-2'));
  ok('AWD shows no due day and is not late', by('FBA-3').dueOn === '' && by('FBA-3').late === 0 && by('FBA-3').lane === 'AWD', by('FBA-3'));
  ok('delivered stays in the list with its stage', by('FBA-4') && by('FBA-4').stage === 'Delivered' && by('FBA-4').late === 0);
  ok('fully returned dispatch is not on the way', !by('FBA-5'));
  ok('a waiting dispatch is not a shipment', !s.some(o => o.ids.includes('w1')));
  ok('no shipment id: the dispatch stands alone', by('f1') && by('f1').shipment === '' && by('f1').pcs === 2);
  ok('oldest shipped first', s[0].key === 'FBA-4' && s[1].key === 'FBA-1', s.map(o => o.key));
  const partly = [ship('p1', 'S1', 10, 'Ridhi FBA', 'FBA-9', '2026-12-10', { fbaReturned: 4 })];
  ok('returned pieces are not counted', page({ rows: partly }).fboShipments(partly, new Map(), TODAY)[0].pcs === 6);
  const bad = [ship('q1', 'S1', 1, 'Ridhi FBA', 'FBA-8', '2026-12-10', { fbaStage: 'Lost at sea' })];
  ok('an unknown stored stage reads as Shipped', page({ rows: bad }).fboShipments(bad, new Map(), TODAY)[0].stage === 'Shipped');
}
/* ---- stage writes ---- */
{ const p = page(), w = p.fboStageWrites(['a1', 'a2'], 'In customs', 'NOW', 'me@x');
  ok('one path per field per movement', Object.keys(w).length === 6 && w['pt_fgiLedger/a2/fbaStage'] === 'In customs' && w['pt_fgiLedger/a1/fbaStageAt'] === 'NOW' && w['pt_fgiLedger/a1/fbaStageBy'] === 'me@x', w);
  ok('a stage of ours only', Object.keys(p.fboStageWrites(['a1'], 'Teleported', 'NOW', 'me')).length === 0);
}
/* ---- the weekly strip ---- */
{ const rows = [
    ship('w1', 'A', 10, 'Ridhi FBA', 'X1', '2026-12-14'),                          // this week (Monday)
    ship('w2', 'A', 20, 'CPC FBA', 'X2', '2026-12-13'),                            // Sunday: last week
    ship('w3', 'A', 30, 'Ridhi FBA', 'X3', '2026-12-07'),                          // last week's Monday
    ship('w4', 'A', 40, 'Ridhi FBA', 'X4', '2026-12-02', { fbaReturned: 10 }),     // week before, 10 came back
    ship('w5', 'A', 50, 'Ridhi FBA', 'X5', '2026-11-20'),                          // too old
    ship('w6', 'A', 5, 'Ridhi FBA', 'X6', '2026-12-10', { fbaStage: 'Delivered' }),  // stage does not matter
    { _id: 'w7', txnType: 'FBA', sku: 'A', qty: 99, issuedFor: 'Ridhi FBA' } ];      // waiting
  const p = page({ rows }), w = p.fboWeeks(rows, TODAY);
  ok('three weeks, this week first', w.length === 3 && w[0].from === '2026-12-14' && w[1].from === '2026-12-07' && w[2].from === '2026-11-30', w.map(x => x.from));
  ok('this week', w[0].total === 10 && w[0].by.SP === 10, w[0]);
  ok('Sunday counts in the week that ends on it; accounts kept apart', w[1].by.CPC === 20 && w[1].by.SP === 35 && w[1].total === 55, w[1]);
  ok('returned pieces are taken off', w[2].total === 30, w[2]);
  ok('older weeks and unshipped ones are left out', w.reduce((t, x) => t + x.total, 0) === 95);
  ok('change words', p.fboChangeWords(10, 55) === '−82%' && p.fboChangeWords(60, 50) === '+20%' && p.fboChangeWords(5, 0) === 'new' && p.fboChangeWords(0, 0) === '' && p.fboChangeWords(50, 50) === '0%');
}
/* ---- the switch: this PC, then everybody (config/flags), then the default ---- */
{ const on = (store, site) => page({ store, site }).fboOn();
  ok('live, nothing set: off', on({}, '') === false);
  ok('test website, nothing set: on', on({}, 'test') === true);
  ok('this PC on beats a flag off', on({ fbaOnway: '1', fbaOnwayLast: '0' }, '') === true);
  ok('this PC off beats the test website', on({ fbaOnway: '0' }, 'test') === false);
  ok('flag on turns live on', on({ fbaOnwayLast: '1' }, '') === true);
  ok('flag off turns the test website off', on({ fbaOnwayLast: '0' }, 'test') === false);
  const store = { fbaOnwayLast: '1' }, p = page({ store });
  p.fboSaveFlag(''); ok('flag removed when config/flags has no answer', !('fbaOnwayLast' in store));
  p.fboSaveFlag('0'); ok('flag kept as 0', store.fbaOnwayLast === '0');
}
/* ---- the switch and the drawing ---- */
{ const rows = [ship('a1', 'S1', 10, 'Ridhi FBA', 'FBA-1', '2026-01-01')];   // long ago, so late whatever today is
  const off = page({ rows, on: false }); off.el('fbaOnway'); off.fboRender();
  ok('switch off: nothing drawn, box hidden', off.el('fbaOnway').classList.hidden === true && off.el('fbaOnway').innerHTML === '');
  const on = page({ rows }); on.fboRender();
  const html = on.el('fbaOnway').innerHTML;
  ok('switch on: box shown with the shipment, its lane, due day and a stage drop-down', on.el('fbaOnway').classList.hidden === false && html.includes('FBA-1') && html.includes('16-01') && html.includes('day(s) late') && html.includes('<select'), html.slice(0, 300));
  const ro = page({ rows, can: false }); ro.fboRender();
  ok('no right to ship: the stage is words, not a drop-down', !ro.el('fbaOnway').innerHTML.includes('<select') && ro.el('fbaOnway').innerHTML.includes('Shipped'));
  const t = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10), mon = page().fboMondayOf(t);
  const back = n => { const d = new Date(mon + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
  const weeksHtml = page({ rows: [ship('k1', 'A', 10, 'Ridhi FBA', 'K1', mon), ship('k2', 'A', 5, 'Ridhi FBA', 'K2', back(7)), ship('k3', 'A', 20, 'Ridhi FBA', 'K3', back(14))] });
  weeksHtml.fboRender();
  ok('the strip shows this week against last week (10 vs 5 = +100%, not vs the week before)', weeksHtml.el('fbaOnway').innerHTML.includes('This week') && weeksHtml.el('fbaOnway').innerHTML.includes('>+100%<'), weeksHtml.el('fbaOnway').innerHTML.slice(-500));
  const err = page({ rows }); err.ctx.FGI.err = 'down'; err.el('fbaOnway'); err.fboRender();
  ok('a screen that could not read is not drawn over', err.el('fbaOnway').classList.hidden === true);
}
/* ---- changing a stage ---- */
(async () => {
  const mk = () => [ship('a1', 'S1', 10, 'Ridhi FBA', 'FBA-1', '2026-12-01'), ship('a2', 'S2', 5, 'Ridhi FBA', 'FBA-1', '2026-12-01')];
  const pick = (key, value) => ({ target: { dataset: { fboKey: key }, value, disabled: false } });
  { const p = page({ rows: mk() }); p.el('fbaMsg'); await p.fboChange(pick('FBA-1', 'In customs'));
    ok('one write holds every movement of the shipment', p.writes.length === 1 && Object.keys(p.writes[0]).length === 6, p.writes);
    ok('the rows in memory follow, as new rows', p.ctx.FGI.rows.every(r => r.fbaStage === 'In customs' && r.fbaStageBy === 'fba@test'));
    ok('the message line says it', p.el('fbaMsg').textContent.includes('In customs') && p.el('fbaMsg').className === 'muted'); }
  { const rows = mk(), p = page({ rows }); const before = JSON.stringify(rows); await p.fboChange(pick('FBA-1', 'In customs'));
    ok('the rows handed in are not changed in place', JSON.stringify(rows) === before); }
  { const p = page({ rows: mk(), fail: true }); p.el('fbaMsg'); await p.fboChange(pick('FBA-1', 'Delivered'));
    ok('a failed save says so loudly and changes nothing', p.el('fbaMsg').className === 'err' && p.el('fbaMsg').textContent.includes('not saved') && p.ctx.FGI.rows.every(r => !r.fbaStage), p.el('fbaMsg')); }
  { const p = page({ rows: mk() }); await p.fboChange(pick('FBA-1', 'Teleported')); await p.fboChange(pick('NOPE', 'Delivered')); await p.fboChange({ target: { dataset: {}, value: 'x' } });
    ok('an unknown stage, shipment or control writes nothing', p.writes.length === 0); }
  { const releases = []; const p = page({ rows: mk(), slow: () => new Promise(r => { releases.push(r); }) }); p.el('fbaMsg');
    const first = p.fboChange(pick('FBA-1', 'In transit')); await Promise.resolve(); await Promise.resolve();
    const second = p.fboChange(pick('FBA-1', 'Delivered')); await Promise.resolve(); await Promise.resolve(); releases.forEach(r => r()); await first; await second;
    ok('a second pick while saving is ignored (double click)', p.writes.length === 1 && p.writes[0]['pt_fgiLedger/a1/fbaStage'] === 'In transit', p.writes); }
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
