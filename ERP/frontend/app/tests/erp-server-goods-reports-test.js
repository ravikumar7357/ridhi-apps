/* THE SERVER CHECK OF THE REPORTS (24 Dec): Last week (read), the headcount boxes, the monthly targets, an article's level, the meeting's
 * notes and the freight sheet (saves). The real functions of the page run on made-up SKUs and people, and what the R-one server works out
 * is its own code, run for real. What must hold is what erp-server-goods-test.js says; and two boxes changed quickly are saved in the
 * order they were changed.
 *   node tests/erp-server-goods-reports-test.js */
const K = require('./erp-server-goods-kit.js');
const { ok, same, copy, tick, src, cut, line, fn, listed, page, slow } = K;
const DB = 'core/database-read.js', LK = 'core/lookups.js', CH = 'reports/charts.js', DD = 'reports/day-by-day-target.js', MT = 'reports/meeting.js', PK = 'reports/production-karigar-analysis.js';
const CODE = [src('core/erp-server.js'), line('core/setup.js', 'const nf = '), line('core/gates.js', 'const obUC = '), line(DB, 'const ptNum = '), fn(DB, 'ptList'), fn(DB, 'ptDtMs'),
  cut(LK, 'let MDB_IX =', 'const mdbOf = '), line(LK, 'const mdbOf = '), src('reports/reports.js'), src('reports/last-week.js'), fn(CH, 'qaApart'), line(CH, 'const REP_TARGET = '),
  cut(CH, "if ($('repKpis')) $('repKpis').addEventListener('change'", '/** After Last week has drawn'), fn(CH, 'repSrvCheck'), fn(CH, 'repRenderWow'),
  line(PK, 'let KA = '), line(PK, 'const paN = '), line(PK, 'const paTeamKey = '), fn(PK, 'paTeamSizes'), fn(PK, 'paTeamSave'), line(DD, 'const kaLevelKey = '), fn(DD, 'kaLevelOf'), fn(DD, 'kaArticles'), fn(DD, 'kaTargetsSave'), fn(DD, 'kaLevelsSave'),
  line(MT, 'let MTG = '), fn(MT, 'mtgDayMs'), line(MT, 'function mtgCanWrite('), cut(MT, 'const mtgMode = ', 'function mtgFreightPlan('), fn(MT, 'mtgFreightPlan'), fn(MT, 'mtgFreightSave'), fn(MT, 'mtgSaveNote'),
  `;this.T = { srvLog, repRenderWow, repWow, kaTargetsSave, kaLevelsSave, mtgFreightSave, mtgSaveNote, paTeamSave, KA, MTG, REP, heads: v => { REP_HEADS = v; }, headsNow: () => REP_HEADS };`,
].join('\n');

/* ---- the made-up factory: weeks are Sunday to Saturday, 22 Dec 2026 is a Tuesday ---- */
const DBASE = {
  pt_masterDB: { a: { sku: 'A1', articleType: 'Kurta', subtype: 'Long', brand: 'Acme', packOf: '2 pcs' }, b: { sku: 'B1', articleType: 'Pillow Insert', brand: 'Acme' }, c: { sku: 'C1', articleType: 'Tablecloth', subtype: 'Round', brand: 'Beta' }, d: { sku: 'D1', articleType: 'Napkin', brand: 'Beta' } },
  pt_baseData: { b1: { id: 'b1', empName: 'Ravi', sku: 'A1', orderNo: 'O1', articleType: 'Kurta', articleSubtype: 'Long', issueDate: '08/12/2026, 10:00', issuePieces: 100, receivedPieces: 60, receivingDate: '16/12/2026, 12:00' } },
  pt_qcChecks: {
    c1: { id: 'c1', sku: 'A1', date: '15/12/2026, 10:00', ok: 50, karigar: 'Ravi', checked: 55, rejected: 5 }, c2: { id: 'c2', sku: 'A1', date: '08/12/2026, 10:00', ok: 20, karigar: '', orderNo: 'O1' },
    c3: { id: 'c3', sku: 'B1', date: '15/12/2026, 10:00', ok: 10, karigar: 'Ravi' }, c4: { id: 'c4', sku: 'C1', date: '16/12/2026, 11:00', ok: 30, karigar: 'Pradeep' },
    c5: { id: 'c5', sku: 'C1', date: '01/12/2026, 11:00', ok: 12, karigar: 'Ravi' }, c6: { id: 'c6', sku: 'D1', date: '25/11/2026, 11:00', ok: 7, karigar: 'Ravi' },
  },
  pt_pressInventory: { p1: { id: 'p1', sku: 'A1', pieces: 40, entryDate: '15/12/2026, 10:00' } }, pt_cuttingData: {}, pt_baseDone: {},
  pt_contractorHeads: { '2026-12-13': { pradeep: 12 }, _settings: { perday: 60 } },
  pt_kaTargets: { perPerson: 30000, by: { ravi: 40000 }, at: '2026-12-01T00:00:00.000Z', setBy: 'x' },
  pt_articleLevel: { kurta__long: { articleType: 'Kurta', subtype: 'Long', level: 'easy', by: 'x', at: '2026-12-01T00:00:00.000Z' } },
  pt_teamSize: { ravi: { name: 'Ravi', sizes: [{ n: 2, from: '2026-11-01', by: 'x', at: '2026-11-01T00:00:00.000Z' }] } },
  pt_meeting: { '2026-12-13': { notes: { stitching: 'old words' } } },
  pt_freight: { 'fr_2026_12_14_SHIP_1': { id: 'fr_2026_12_14_SHIP_1', date: '2026-12-14', no: 'SHIP-1', mode: 'Air', carrier: 'A carrier', cartons: 4, kg: 80, pcs: 200, amount: 12000, cur: 'INR', notes: '', by: 'x', at: '2026-12-15T00:00:00.000Z' } },
};
const given = db => ({
  PT: { base: listed(db.pt_baseData), cut: [] }, PTG: { press: listed(db.pt_pressInventory), mdb: listed(db.pt_masterDB), qc: [], busy: false, err: '' }, QC: { checks: listed(db.pt_qcChecks) }, FGI: { rows: null }, VO: { rows: [] },
  ptHas: () => true, ptEmpty: () => {}, renderRep: () => {}, renderKa: () => {}, repChartsOff: () => {}, repManpowerCard: () => '', repTrendSvg: () => '', repShareSvg: () => '', repPctCell: () => '', repSparkSvg: () => '',
  PA: { team: copy(db.pt_teamSize) }, renderPa: () => {}, paSrvCheck: () => {}, kaSrvCheck: () => {},
  paWeeks: () => ['2026-12-13'], paWkStartMs: () => 0, rateFor: () => 0,
});
const start = S => { const c = x => copy(S.db[x]); S.T.heads(c('pt_contractorHeads')); S.T.KA.targets = c('pt_kaTargets'); S.T.KA.levels = c('pt_articleLevel'); S.T.MTG.meet = c('pt_meeting'); S.T.MTG.freight = listed(S.db.pt_freight); };
const P = (db, boxes) => ({ code: CODE, given, start, says: ['repMsg'], db: Object.assign({}, DBASE, db), boxes: Object.assign({ repWk: '', repBrand: '' }, boxes) });
/** A box of the week's figures, changed. */
const typed = (S, week, name, value) => S.box('repKpis').on.change({ target: { closest: () => ({ getAttribute: () => week + '|' + name, value }) } });
const HEAD = ['Date', 'Order / Shipment No', 'Mode', 'Carrier', 'Cartons', 'Weight kg', 'Pieces', 'Freight', 'Currency', 'Notes'];
const SHEET = [HEAD, ['14-12-2026', 'SHIP-1', 'Air', 'A carrier', 4, 80, 200, '12000', 'INR', ''], ['15-12-2026', 'SHIP-2', 'lc air', '', '', '12.5', '', '1,250.50', 'usd', 'urgent'], ['16/12/2026', 'ORD 9', 'Sea', 'B line', 10, 300, 900, 0, '', '']];
const SAVES = [
  ['the heads of a contractor for the week', 'report-saves-a', P(), S => typed(S, '2026-12-13', 'Pradeep', '14')],
  ['the days worked, more than a week has', 'report-saves-a', P(), S => typed(S, '2026-12-13', '_days', '9')],
  ['a box emptied', 'report-saves-a', P(), S => typed(S, '2026-12-13', 'Pradeep', '')],
  ['the days emptied: six again', 'report-saves-a', P(), S => typed(S, '2026-12-13', '_days', '')],
  ['the pieces a day', 'report-saves-a', P(), S => typed(S, '_settings', 'perDay', '75')],
  ['the weekly target emptied: the usual one again', 'report-saves-a', P(), S => typed(S, '_settings', 'target', '')],
  ['the monthly targets', 'report-saves-a', P(), S => S.T.kaTargetsSave('32000.4', { ravi: '40000', asha: '' })],
  ['the first targets', 'report-saves-a', P({ pt_kaTargets: null }), S => { S.T.KA.targets = {}; return S.T.kaTargetsSave('25000', { ravi: '' }); }],
  ['the people working under a name, from a new date', 'report-saves-a', P(), S => S.T.paTeamSave('Ravi', '4', '2026-12-13')],
  ['the first team size of a name', 'report-saves-a', P(), S => S.T.paTeamSave(' Pradeep ', '3', '2026-12-13')],
  ['levels: one given, one changed', 'report-saves-b', P(), S => S.T.kaLevelsSave({ kurta__long: 'hard', tablecloth__round: 'mid', napkin__: '' })],
  ['a level taken off', 'report-saves-b', P(), S => S.T.kaLevelsSave({ kurta__long: '' })],
  ['a meeting note', 'report-saves-b', P(), S => S.T.mtgSaveNote('2026-12-13', 'stitching', 'two karigars away\nback on Monday')],
  ['a meeting note wiped', 'report-saves-b', P(), S => S.T.mtgSaveNote('2026-12-13', 'stitching', '')],
  ['the freight sheet: one line known already, two new', 'report-saves-b', P(), S => S.T.mtgFreightSave(copy(SHEET))],
];
const ACTIONS = { 'report-saves-a': ['actions/report-saves-a', 'reportSavesA', 'checkReportSavesA'], 'report-saves-b': ['actions/report-saves-b', 'reportSavesB', 'checkReportSavesB'], 'reports-weekly': ['reads/reports-weekly', 'buildReportsWeekly', 'checkReportsWeeklyQuery'],
  registers: ['rules-biz/reports-weekly-rules', 'repRegisters', 'mdbOf'] };      // how the server lays the registers out for that read
const save = what => SAVES.find(s => s[0] === what);

(async () => {
  const server = await K.loadServer(__filename, ACTIONS);
  await K.runSaves(server, SAVES);

  console.log('== the questions not asked ==');
  { const none = async (what, go, writes) => { const S = page(Object.assign({}, P(), { on: true, mode: 'other' })); const r = await go(S); ok(what, !S.sent.length && S.writes().length === writes, JSON.stringify([r, S.sent, S.writes().length])); };
    await none('a box that already says that: saved as today, not compared', S => typed(S, '2026-12-13', 'Pradeep', '12'), 1);
    await none('targets that are the same', S => S.T.kaTargetsSave('30000', { ravi: '40000' }), 1);
    /* the names' own targets sit under `by`, which the comparison leaves out: such a save would be called the same whatever the server made of it */
    await none('a name\'s own target changed: saved as today, not compared', S => S.T.kaTargetsSave('30000', { ravi: '45000' }), 1);
    await none('a name\'s own target changed together with the per-person figure', S => S.T.kaTargetsSave('32000', { ravi: '40000', binu: 21000 }), 1);
    await none('a name\'s own target taken off', S => S.T.kaTargetsSave('32000', { ravi: '' }), 1);
    await none('targets that could not be read before', S => { S.T.KA.targets = null; return S.T.kaTargetsSave('32000', { ravi: '40000' }); }, 1);
    await none('a target that is no amount', S => S.T.kaTargetsSave('many', {}), 0);
    await none('levels with nothing changed', S => S.T.kaLevelsSave({ kurta__long: 'easy' }), 0);
    await none('a note that already says that', S => S.T.mtgSaveNote('2026-12-13', 'stitching', 'old words'), 1);
    await none('a sheet with a line that cannot be read', S => S.T.mtgFreightSave([HEAD, ['14-12-2026', 'SHIP-1', 'Rail', '', '', '', '', '5', '', '']]), 0);
    await none('a sheet with only lines known already', S => S.T.mtgFreightSave(copy(SHEET.slice(0, 2))), 1);
    await none('a sheet before the stored lines are read', S => { S.T.MTG.freight = null; return S.T.mtgFreightSave(copy(SHEET)); }, 1); }

  console.log('== changed again while the server is waited for ==');
  { const S = slow(P());
    const a = typed(S, '2026-12-13', 'Pradeep', '14'), b = typed(S, '2026-12-13', 'Pradeep', '15'); await tick(); S.open(); await Promise.all([a, b]);
    ok('a box: both changes are saved, the last one last', same(S.writes().map(w => w.v), [14, 15]) && S.db.pt_contractorHeads['2026-12-13'].pradeep === 15 && S.T.headsNow()['2026-12-13'].pradeep === 15, JSON.stringify(S.writes())); }
  { const S = slow(P());
    const a = S.T.mtgSaveNote('2026-12-13', 'stitching', 'one'), b = S.T.mtgSaveNote('2026-12-13', 'stitching', 'two'); await tick(); S.open(); await Promise.all([a, b]);
    ok('a note: both are saved, the last one last', same(S.writes().map(w => w.v), ['one', 'two']) && S.db.pt_meeting['2026-12-13'].notes.stitching === 'two', JSON.stringify(S.writes())); }
  for (const what of ['the monthly targets', 'levels: one given, one changed', 'the freight sheet: one line known already, two new']) {
    const [, , o, go] = save(what), S = slow(o), a = go(S); await tick(); const b = await go(S); S.open(); const r = await a;
    ok(what + ': the second press is told to wait and the first saves once', r === '' && /still being saved/.test(b) && S.writes().length === 1 && S.sent.length === 1, JSON.stringify([r, b, S.writes().length]));
  }

  console.log('== another figure is found, and a save that fails still says so ==');
  if (server) for (const [what, spoil] of [['the heads of a contractor for the week', c => { c[0].v = 13; }], ['the monthly targets', c => { c.forEach(x => { if (/perPerson$/.test(x.p)) x.v = 1; else if (x.v && typeof x.v === 'object') x.v.perPerson = 1; }); }],
    ['the freight sheet: one line known already, two new', c => { c[0].v.amount = 1; }], ['a level taken off', c => { c[0].v = { level: 'easy' }; }]]) {
    const [, , o, go] = save(what);
    const S = page(Object.assign({}, o, { on: true, mode: async (name, body, db) => { const a = await K.trial(server, name, body, db, o); if (a.ok) spoil(a.changes); return a; } }));
    await go(S); const l = S.log().slice(-1)[0] || {};
    ok(what + ': one figure of the server changed is a difference, and the page saves its own', l.kind === 'differs' && S.writes().length === 1, JSON.stringify(l));
  }
  for (const what of ['the heads of a contractor for the week', 'the monthly targets', 'levels: one given, one changed', 'a meeting note', 'the freight sheet: one line known already, two new']) {
    const [, , o, go] = save(what);
    const run = async on => { const S = page(Object.assign({}, o, { on, mode: 'other', failWrite: true })), one = async () => { try { return (await go(S)) || ''; } catch (e) { return 'threw: ' + e.message; } }; return [await one(), S.said(), await one()]; };
    const a = await run(false), b = await run(true);
    ok(what + ': the same words with the check on and off, and it can be done again', same(a, b) && /offline/.test(JSON.stringify(a)), JSON.stringify([a, b]));
  }

  console.log('== reports-weekly: Last week ==');
  const NAME = 'reports-weekly';
  const real = spoil => async (name, body, db) => {
    const c = server[NAME].check(body, K.NOW); if (c.error) return { ok: false, error: c.error };
    const out = copy(server[NAME].run(server.registers.run(copy(db)), c.q, K.NOW)); if (spoil) spoil(out);
    return Object.assign({ ok: true }, out);
  };
  const drawn = S => [S.box('repTable').innerHTML, S.box('repKpis').innerHTML, S.box('repMsg').innerHTML, S.box('repMsg').textContent];
  const see = async (o, db, boxes) => { const S = page(Object.assign(P(db, boxes), o)); S.T.repRenderWow(); await tick(150); return S; };
  for (const [what, boxes] of [['the last full week, every brand', {}], ['another week', { repWk: '2026-12-06' }], ['one brand', { repBrand: 'Beta' }], ['a week with nothing in it', { repWk: '2026-09-06' }]]) {
    const off = await see({ mode: 'other' }, {}, boxes), on = await see({ on: true, mode: server ? real() : 'other' }, {}, boxes);
    ok(what + ': off, nothing is asked; on, the screen is the same', !off.sent.length && !off.log().length && same(drawn(on), drawn(off)) && !!drawn(off).join(''), JSON.stringify(off.sent));
    if (server) { const l = on.log().slice(-1)[0] || {}; ok(what + ': asked once, and the server\'s own code has the same rows and figures', on.sent.length === 1 && on.sent[0].url.endsWith('/erp/read/' + NAME) && !server[NAME].check(on.sent[0].body, K.NOW).error && l.kind === 'same', JSON.stringify([l, on.sent.length])); }
  }
  if (server) {
    const S = await see({ on: true, mode: real() });
    S.T.repRenderWow(); await tick(60); ok('drawn again: not asked again', S.sent.length === 1);
    S.box('repBrand').value = 'Acme'; S.T.repRenderWow(); await tick(60); ok('another brand: asked again, the same', S.sent.length === 2 && S.log().slice(-1)[0].kind === 'same', JSON.stringify(S.log()));
    S.ctx.QC.checks = S.ctx.QC.checks.slice(); S.T.repRenderWow(); await tick(60); ok('the checks read again: asked again', S.sent.length === 3);
    for (const [what, spoil] of [['a figure', o => { o.rows[0].prod++; }], ['a row less', o => { o.rows.pop(); o.total--; }], ['an earlier week', o => { o.rows[0].hist[1] += 2; }], ['other weeks', o => { o.weeks[0] = '2026-01-04'; }]]) {
      const T = await see({ on: true, mode: real(spoil) }), l = T.log().slice(-1)[0] || {}; ok(what + ' of the server is not the page\'s: a difference, looked at twice', l.kind === 'differs' && T.sent.length === 2, JSON.stringify([l, T.sent.length]));
    }
  }
  for (const mode of ['down', 'refuses', 'silent']) { const off = await see({}), S = await see({ on: true, mode }); ok(`the server ${mode}: the screen is the same, and nothing is called the same`, same(drawn(S), drawn(off)) && S.sent.length === 1 && S.log().every(l => l.kind === 'none'), JSON.stringify(S.log())); }
  for (const [what, spoil] of [['the registers are still being read', S => { S.ctx.PTG.busy = true; }], ['a register could not be read', S => { S.ctx.PTG.err = 'x'; }], ['the quality checks are not here', S => { S.ctx.QC.checks = []; }], ['the job work register is not here', S => { S.ctx.ptHas = () => false; }]]) {
    const S = page(Object.assign(P(), { on: true, mode: 'other', start: T => { start(T); spoil(T); } })); S.T.repRenderWow(); await tick(60);
    ok('not asked while ' + what, !S.sent.length, JSON.stringify(S.sent)); }
  K.finish();
})().catch(e => { console.error(e); process.exit(1); });
