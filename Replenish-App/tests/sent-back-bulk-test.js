/* SENT BACK BY PPC — BULK DELETE / SEND (Ravi, 18 Dec 2026).  node tests/sent-back-bulk-test.js
 * The card has a tick box a row and Select all; ticked lines are deleted together with one reason (the single delete, run for each line),
 * or sent to PPC together. Nothing is deleted without a reason; permissions follow the single buttons. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'flow', 'flow-back.js'), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (d ? ' — ' + d : '')); } };
function run(opts) {
  const lines = [1, 2, 3].map(i => ({ orderNo: 'AMZ-1-SEA', sku: 'SKU' + i, qty: 5, color: 'Red', size: '60x60', ppcBack: { why: 'sku', at: '2026-12-17T01:00:00Z', by: 'v@x' }, open: true, cut: i === 2 ? 4 : 0, issued: 0, received: 0, pressed: 0 }));
  const log = { patch: [], del: [], dlg: null, again: null }, ticked = opts.ticked || [];
  const els = {};
  const ctx = {
    console, esc: s => String(s == null ? '' : s), nf: n => String(n), obUC: s => String(s || '').toUpperCase().trim(), $: id => els[id] || null, ME: { email: 'r@x', admin: opts.can !== false, tabs: [] },
    ordLines: () => lines, flowIsBack: l => !!l.ppcBack, flowBackTxt: w => w, flowBackSays: () => 'SKU wrong', flowCanAgain: () => opts.can !== false,
    odrCanAnswer: () => opts.canDel !== false, odrId: (o, s) => 'odr_' + o + '_' + s,
    odrWork: l => { const a = l.cut || 0; return { any: a > 0, text: a ? a + ' cut' : '' }; },
    SOX: { rows: [] }, ptOpenDialog: c => { log.dlg = c; }, ptPatch: async u => { log.patch.push(u); }, odrDeleteRun: async ids => { log.del.push(ids); return ''; },
    flowBackWrite: async () => '', ptImgCell: () => '',
    document: { addEventListener() {}, querySelectorAll: sel => (sel === '[data-flbsel]:checked' ? ticked.map(v => ({ dataset: { flbsel: v } })) : []), getElementById: () => null },
  };
  vm.createContext(ctx); vm.runInContext(SRC + '\n;this.flowBackCard=flowBackCard;this.flowBackDelSelOpen=flowBackDelSelOpen;', ctx);
  ctx.flowAgainOpen = items => { log.again = items; };
  return { ctx, log, els };
}
(async () => {
  let r = run({});
  const html = r.ctx.flowBackCard();
  ok('a tick box on every row', (html.match(/data-flbsel=/g) || []).length === 3);
  ok('Select all is there', html.includes('id="flbAll"') && html.includes('Select all 3'));
  ok('Delete selected and Send selected buttons are there', html.includes('data-flbdelsel') && html.includes('data-flbagainsel'));
  ok('the single Delete button is kept', (html.match(/data-flbdel=/g) || []).length === 3);
  r = run({ canDel: false, can: false });
  const h2 = r.ctx.flowBackCard();
  ok('no right to delete or send → no tick boxes, no bar', !h2.includes('data-flbsel') && !h2.includes('flbAll'));
  r = run({ canDel: false });
  ok('can send but not delete → no Delete selected', r.ctx.flowBackCard().includes('data-flbagainsel') && !r.ctx.flowBackCard().includes('data-flbdelsel'));
  r = run({ ticked: ['AMZ-1-SEA|SKU1', 'AMZ-1-SEA|SKU2'] });
  r.ctx.flowBackDelSelOpen();
  ok('the dialog opens for the 2 ticked lines', r.log.dlg && /Delete 2 lines/.test(r.log.dlg.title));
  ok('work booked is warned about in red', /Work is booked against 1/.test(r.log.dlg.html) && r.log.dlg.html.includes('SKU2'));
  r.els.flbdWhyAll = { value: '' };
  ok('no reason → nothing is deleted', (await r.log.dlg.onSave()) === 'Say why they go.' && !r.log.del.length && !r.log.patch.length);
  r.els.flbdWhyAll = { value: 'MCF fulfilled' };
  const er = await r.log.dlg.onSave();
  ok('with a reason: one save, one delete run for both ids', er === '' && r.log.patch.length === 1 && Object.keys(r.log.patch[0]).length === 2 && r.log.del.length === 1 && r.log.del[0].length === 2, JSON.stringify(r.log.del));
  const rec = Object.values(r.log.patch[0])[0];
  ok('each request carries order, sku, why and who', rec.orderNo === 'AMZ-1-SEA' && /MCF fulfilled/.test(rec.why) && rec.by === 'r@x' && rec.from === 'ppcBack');
  r = run({ ticked: [] }); r.ctx.flowBackDelSelOpen();
  ok('nothing ticked → no dialog', !r.log.dlg);
  r = run({ ticked: ['AMZ-1-SEA|SKU1'], canDel: false }); r.ctx.flowBackDelSelOpen();
  ok('no delete right → no dialog', !r.log.dlg);
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
