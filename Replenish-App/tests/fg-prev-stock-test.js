/* RECEIVE: PREVIOUS STOCK (NO QC) — every rule and refusal of fg-prev-stock.js.
 *   node tests/fg-prev-stock-test.js
 * Runs the file on its own with made-up stand-ins: the master, the ledger rows, who may edit and a write (ptPatch) that can fail. */
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' - ' + extra : '')); } };
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8').replace(/\r\n/g, '\n');
const SRC = read('src', 'app', 'inventory', 'fg-prev-stock.js');

const MASTER = [
  { sku: 'NAP-RED-18', articleType: 'Napkin', color: 'Red', size: '18x18', brand: 'Ridhi' },
  { sku: 'NAP-BLU-18', articleType: 'Napkin', color: 'Blue', size: '18x18', brand: 'Ridhi' },
  { sku: 'TOW-GRN-16', articleType: 'Kitchen Towel', color: 'Green', size: '16x28', brand: 'Ridhi' },
  { sku: 'MAT-OAK-30', articleType: 'Placemat', color: 'Oak Brown', size: '30x45', brand: 'CPC' }];

/** A world. o: { canEdit, master, rows, writeFails, today } */
function world(o = {}) {
  const W = { patches: [], msg: { className: '', textContent: '' }, renders: 0, master: o.master || MASTER, tries: 0 };
  const ctx = {
    console, obUC: s => String(s || '').trim().toUpperCase(), fgiNum: v => Number(v) || 0, esc: s => String(s),
    FGI_NO_EDIT: 'You may not change the ledger.', FGIG_PIECES_WHY: 'Put in how many pieces, as a whole number (1 or more).',
    fgigPieces: t => { const x = String(t == null ? '' : t).trim(); return /^\d+$/.test(x) ? parseInt(x, 10) : 0; },
    fgiCanEdit: () => o.canEdit !== false, ME: { email: 'umesh@test' },
    PTG: { mdb: W.master }, FGI: { rows: o.rows ? JSON.parse(JSON.stringify(o.rows)) : [] },
    fgiNeedMaster: async () => { if (o.masterGone) ctx.PTG.mdb = []; },
    fgiSkuFind: (raw) => {
      const words = String(raw || '').toLowerCase().split(/[\s·,]+/).filter(Boolean);
      if (!words.length || String(raw).trim().length < 2) return [];
      return ctx.PTG.mdb.filter(r => words.every(w => (r.sku + ' ' + [r.articleType, r.color, r.size].join(' ')).toLowerCase().includes(w))).map(r => r.sku);
    },
    fgiNewId: p => p + '-ID1', dToday: () => o.today || '2026-12-17',
    ptPatch: async u => { W.tries++; if (o.writeFails && W.tries <= o.writeFails) throw new Error('offline'); W.patches.push(JSON.parse(JSON.stringify(u))); },
    fgiSrvStale: () => {}, renderFgi: () => { W.renders++; },
    $: id => (id === 'fgMsg' ? W.msg : null),
  };
  vm.createContext(ctx);
  vm.runInContext(SRC + '\n;this.__x = { fgpPlan, fgpSave, fgpDay, fgpResolve, fgpTwins, FGP_MAX };', ctx);
  W.ctx = ctx; W.x = ctx.__x;
  W.form = (rows, extra) => Object.assign({ rows, iso: '2026-12-10', from: 'Old godown stock', note: '' }, extra || {});
  return W;
}
const R = (...a) => a.map(([sku, qty]) => ({ sku, qty }));

(async () => {
  console.log('== checking the form ==');
  {
    const W = world();
    const plan = f => W.x.fgpPlan(f, '2026-12-17');
    const good = plan(W.form(R(['NAP-RED-18', '120'], ['tow-grn-16', '45'])));
    ok('a good form: both lines, SKUs in capitals, the date day-first',
      !good.err && JSON.stringify(good.lines) === '[{"sku":"NAP-RED-18","qty":120},{"sku":"TOW-GRN-16","qty":45}]' && good.date === '10/12/2026', JSON.stringify(good));
    ok('blank lines in between are ignored', plan(W.form(R(['', ''], ['NAP-RED-18', '5'], ['  ', ' '], ['TOW-GRN-16', '2']))).lines.length === 2);
    ok('no lines at all: refused in words', /Nothing to add/.test(plan(W.form(R(['', ''], ['', '']))).err || ''));
    ok('where it came from is required', /where this stock came from/.test(plan(W.form(R(['NAP-RED-18', '5']), { from: '  ' })).err || ''));
    ok('the date is required', /date this stock is counted from/.test(plan(W.form(R(['NAP-RED-18', '5']), { iso: '' })).err || ''));
    ok('a day that does not exist (30 Feb) is refused', /date this stock is counted from/.test(plan(W.form(R(['NAP-RED-18', '5']), { iso: '2026-02-30' })).err || ''));
    ok('a date in the future is refused', /in the future/.test(plan(W.form(R(['NAP-RED-18', '5']), { iso: '2026-12-18' })).err || ''));
    ok('today is allowed', !plan(W.form(R(['NAP-RED-18', '5']), { iso: '2026-12-17' })).err);
    ok('a SKU that is not in the master is named with its line', /Line 2: ZZZ-9 is not in the master database/.test(plan(W.form(R(['NAP-RED-18', '5'], ['ZZZ-9', '3']))).err || ''));
    ok('an article name that fits one SKU is that SKU', plan(W.form(R(['kitchen towel green', '4']))).lines[0].sku === 'TOW-GRN-16');
    ok('an article name that fits several must be picked', /Line 1: "napkin" fits 2 articles/.test(plan(W.form(R(['napkin', '4']))).err || ''));
    ok('pieces missing: refused with the line and SKU', /Line 1 \(NAP-RED-18\): Put in how many pieces/.test(plan(W.form(R(['NAP-RED-18', '']))).err || ''));
    ok('pieces 0, a fraction, or letters are refused', ['0', '2.5', '3abc', '-4'].every(q => /how many pieces/.test(plan(W.form(R(['NAP-RED-18', q]))).err || '')));
    ok('a quantity with no SKU is refused', /Line 1: put in the SKU/.test(plan(W.form(R(['', '5']))).err || ''));
    ok('more than the cap in one line is refused as a typo', /more than 100000 in one line/.test(plan(W.form(R(['NAP-RED-18', '100001']))).err || '') && !plan(W.form(R(['NAP-RED-18', '100000']))).err);
    ok('the same SKU on two lines is refused, not added up', /NAP-RED-18 is on lines 1 and 3/.test(plan(W.form(R(['NAP-RED-18', '5'], ['TOW-GRN-16', '1'], ['nap-red-18', '2']))).err || ''));
    const none = world({ canEdit: false });
    ok('without the right to edit the ledger: refused first, nothing else asked', none.x.fgpPlan(none.form(R(['NAP-RED-18', '5'])), '2026-12-17').err === 'You may not change the ledger.');
  }
  console.log('== saving ==');
  {
    const W = world();
    const why = await W.x.fgpSave(W.form(R(['NAP-RED-18', '120'], ['TOW-GRN-16', '45']), { note: 'counted by hand' }));
    ok('it goes through', why === '', why);
    ok('ONE write holds both rows (all or none)', W.patches.length === 1 && Object.keys(W.patches[0]).length === 2);
    const recs = Object.values(W.patches[0] || {});
    ok('each row is stock (OPENING) marked previous stock and not QC-passed, with date, source, note and who',
      recs.every(r => r.txnType === 'OPENING' && r.prevStock === true && r.noQc === true && r.date === '10/12/2026' && r.receivedFrom === 'Old godown stock' && r.remarks === 'counted by hand' && r.createdBy === 'umesh@test' && r.createdAt) && recs[0].qty === 120 && recs[1].qty === 45);
    ok('the row ids are fixed per form', recs.map(r => r._id).join() === 'PRV-ID1-1,PRV-ID1-2', recs.map(r => r._id).join());
    ok('the rows are in the screen\'s ledger and it was redrawn', W.ctx.FGI.rows.length === 2 && W.renders === 1);
    ok('the message says what was added, and that it is not QC-passed', /2 SKU\(s\), 165 piece\(s\)/.test(W.msg.textContent) && /not QC-passed/.test(W.msg.textContent) && W.msg.className === 'muted');
    await W.x.fgpSave(W.form(R(['NAP-RED-18', '120'], ['TOW-GRN-16', '45']), { note: 'counted by hand' }));
    ok('pressed again after it went through: the same rows again, not new ones (the twin question is asked first)', W.ctx.FGI.rows.length === 2);
  }
  {
    const W = world({ rows: [{ _id: 'OLD', txnType: 'OPENING', prevStock: true, sku: 'NAP-RED-18', qty: 120, date: '10/12/2026' }] });
    const f = W.form(R(['NAP-RED-18', '120'], ['TOW-GRN-16', '45']));
    const first = await W.x.fgpSave(f);
    ok('the same SKU, pieces and date already entered as previous stock: asked once, nothing written', /NAP-RED-18 already entered as previous stock on 10\/12\/2026/.test(first) && W.patches.length === 0, first);
    const second = await W.x.fgpSave(f);
    ok('pressed again: it is a second lot, it is saved', second === '' && W.patches.length === 1);
    const W2 = world({ rows: [{ _id: 'OLD', txnType: 'OPENING', prevStock: true, sku: 'NAP-RED-18', qty: 100, date: '10/12/2026' }] });
    ok('other pieces on the same day: not a twin, saved at once', await W2.x.fgpSave(W2.form(R(['NAP-RED-18', '120']))) === '');
    const W3 = world({ rows: [{ _id: 'OLD', txnType: 'OPENING', sku: 'NAP-RED-18', qty: 120, date: '10/12/2026' }] });
    ok('an ordinary opening row is not a twin', await W3.x.fgpSave(W3.form(R(['NAP-RED-18', '120']))) === '');
  }
  {
    const W = world({ writeFails: 1 });
    const f = W.form(R(['NAP-RED-18', '120'], ['TOW-GRN-16', '45']));
    const first = await W.x.fgpSave(f);
    ok('a failing write: nothing is saved, the sentence says so and what to do', /Nothing was saved \(offline\)/.test(first) && /press save again/.test(first) && W.ctx.FGI.rows.length === 0 && W.renders === 0, first);
    const second = await W.x.fgpSave(f);
    ok('pressed again it saves, with the same row ids', second === '' && Object.keys(W.patches[0]).join() === 'pt_fgiLedger/PRV-ID1-1,pt_fgiLedger/PRV-ID1-2', JSON.stringify(W.patches));
  }
  {
    const W = world({ masterGone: true });
    const why = await W.x.fgpSave(W.form(R(['NAP-RED-18', '5'])));
    ok('the master could not be read at save: nothing saved, in words', /master database could not be read/.test(why) && W.patches.length === 0, why);
    const W2 = world();
    ok('a refused form writes nothing', (await W2.x.fgpSave(W2.form(R(['ZZZ-9', '5'])))).length > 0 && W2.patches.length === 0);
  }
  console.log('== the file is wired in ==');
  {
    const order = read('src', 'app', 'ORDER').split('\n').map(s => s.trim());
    ok('it is in the join order, after the ledger it uses and once only', order.filter(l => l === 'inventory/fg-prev-stock.js').length === 1 && order.indexOf('inventory/fg-prev-stock.js') > order.indexOf('inventory/fg-change-remove.js'));
    ok('the Receive tab has the button on the page and in its control list', /<button id="fgPrev"[^>]*>Previous stock \(no QC\)<\/button>/.test(read('src', 'index.html')) && /key: 'receive'[^\n]*'fgPrev'/.test(read('src', 'app', 'inventory', 'fg-tabs.js')));
    ok('only who may edit the ledger sees the button', /\$\('fgPrev'\)\.classList\.toggle\('hide', !fgiCanEdit\(\)\)/.test(read('src', 'app', 'inventory', 'finished-goods.js')));
    ok('History calls it "previous stock (no QC)" and the delete box names it', /r\.prevStock \? 'previous stock \(no QC\)'/.test(read('src', 'app', 'inventory', 'finished-goods.js')) && /Previous stock \(no QC\)/.test(read('src', 'app', 'inventory', 'fg-change-remove.js')));
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
