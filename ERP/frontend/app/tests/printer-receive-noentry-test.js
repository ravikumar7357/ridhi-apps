/* "PRINTER RECEIVE" ON THE PRINTER'S VIEW (vendors/portal/printer-receive-noentry.js).
 *   node tests/printer-receive-noentry-test.js
 * What must hold: the button only for whoever core/access-owners.js lets, where they may receive; the receipt goes through the usual save, marked with why; never more than
 * is still to come; refused once the printer has entered it; nothing saved on any refusal; a second press during a save is refused. */
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '..', 'src', 'app');
const rd = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
const NE = rd('vendors/portal/printer-receive-noentry.js'), BP = rd('orders/board-receive-bypass.js'), FR = rd('flow/flow-receive.js');
const why = BP.slice(BP.indexOf('const SHPB_BYPASS_WHY ='), BP.indexOf('];\n', BP.indexOf('const SHPB_BYPASS_WHY =')) + 3);
const owners = rd('core/access-owners.js');
const line = head => { const i = FR.indexOf(head); if (i < 0) throw new Error(head + ' not found'); return FR.slice(i, FR.indexOf('\n', i)) + '\n'; };
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (d ? ' — ' + d : '')); } };

function load(o) {
  o = o || {};
  const saves = [], x = { unit: 'm', need: 10, left: 6, back: 4, code: 'P1', notSent: 0 };
  const v = Object.assign({ unit: 'm', most: 7, pending: 0, t: [{ key: 'k', x, weight: 10, cap: 7 }] }, o.v || {});
  const ctx = {
    ME: { tabs: ['vend'], email: o.email || 'ravi@thefabricrush.com', admin: !!o.admin },
    VP: { code: 'P1', rows: [{ id: 'o1', orderNo: 'VPO-9', lines: [{ sku: 'A' }] }] }, VPR: { saving: '', said: '' }, voLines: r => r.lines,
    vprMay: () => o.may !== false, vprOffer: () => v, vprSplit: q => ({ k: q }), vprSay() {}, renderVp() {},
    esc: s => String(s), nf: n => String(n), flowR2: n => Math.round((+n || 0) * 100) / 100, dToday: () => '2026-12-28', flowVoProgSync() {},
    flowDueRecvSave: async (pk, got, opt) => { saves.push({ pk, got, opt }); ctx.flowDueRecvSave.said = 'Received.'; return o.saveErr || ''; },
  };
  const names = Object.keys(ctx);
  const A = new Function(...names, why + owners + line('const flowQtyTxt =') + line('const FLOW_CLOTH_OVER =') + line('const flowMostOf =') + NE
    + '\nreturn { vprNoEntryBtn, vprNoEntryLeft, vprNoEntrySave };')(...names.map(k => ctx[k]));
  return Object.assign(A, { saves, v, ctx });
}
const F = { qty: 6, date: '2026-12-28', why: 'here', note: '', deduct: true };

(async () => {
  const A = load();
  ok('Ravi gets the button', /data-vprnoentry="o1\|0"/.test(A.vprNoEntryBtn(A.v, 'o1|0')));
  ok('the view-only box gets none', load({ may: false }).vprNoEntryBtn(A.v, 'o1|0') === '');
  ok('the window starts with what is still to come (6 m), not the 10% over', A.vprNoEntryLeft(A.v) === 6, A.vprNoEntryLeft(A.v));

  const er = await A.vprNoEntrySave('o1|0', F), s = A.saves[0] || { got: {}, opt: {} };
  ok('6 m saves once through the usual receive save, marked with why', !er && A.saves.length === 1 && s.pk === 'P1' && s.got.k === 6
    && /not entered them/.test(s.opt.bypass.why) && /^Received without the printer's entry/.test(s.opt.note), er + JSON.stringify(A.saves));

  const refused = async (name, o, f, re) => { const R = load(o), e = await R.vprNoEntrySave('o1|0', Object.assign({}, F, f));
    ok(name, re.test(e) && R.saves.length === 0, e); };
  ok('Vikas gets it', load({ email: 'Vikas.Mahawar@thefabricrush.com' }).vprNoEntryBtn(A.v, 'o1|0') !== '');
  ok('Deepak gets it; other staff and other admins do not', load({ email: 'deepak@ridhihome.com' }).vprNoEntryBtn(A.v, 'o1|0') !== ''
    && load({ email: 'store@x' }).vprNoEntryBtn(A.v, 'o1|0') === '' && load({ email: 'admin@x', admin: true }).vprNoEntryBtn(A.v, 'o1|0') === '');
  await refused('another admin: refused', { email: 'admin@x', admin: true }, {}, /You cannot receive without/);
  await refused('no right: refused', { may: false }, {}, /do not have the right/);
  await refused('the printer entered it meanwhile: refused', { v: { pending: 3 } }, {}, /use Receive/);
  await refused('more than still to come: refused', {}, { qty: 8 }, /more than/);
  await refused('nothing typed: refused', {}, { qty: 0 }, /how much/);
  await refused('no reason: refused', {}, { why: '' }, /Pick why/);
  await refused('"Other" with no note: refused', {}, { why: 'other' }, /Write the reason/);
  await refused('half a piece: refused', { v: { unit: 'pcs' } }, { qty: 1.5 }, /whole/);

  const Bad = load({ saveErr: 'Could not save: offline' });
  ok('a failed save is said as it is, and the next press is not blocked', /offline/.test(await Bad.vprNoEntrySave('o1|0', F)) && Bad.ctx.VPR.saving === '');
  const D = load(), [a, b] = await Promise.all([D.vprNoEntrySave('o1|0', F), D.vprNoEntrySave('o1|0', F)]);
  ok('pressed twice: one save', D.saves.length === 1 && !a && /Still saving/.test(b), JSON.stringify([a, b]));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
