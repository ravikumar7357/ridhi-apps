/* WHO GIVES ACCESS, AND WHO RECEIVES WITHOUT THE PRINTER'S ENTRY (core/access-owners.js; Ravi, 1 Jan).
 *   node tests/access-owners-test.js
 * What must hold: only the two owners give access, and only while they are admins; the people added for the printer bypass get that and
 * nothing more; being an admin gives neither; every screen that gives access asks the same function. */
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'app', f), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n); } };

const rulesFor = me => new Function('ME', read('core/access-owners.js') + '\nreturn { gives: mayGiveAccess(), bypass: mayBypassPrinter(), owners: ACCESS_OWNERS, also: BYPASS_ALSO };')(Object.assign({ tabs: ['ord'] }, me));
const { owners, also } = rulesFor({});

ok('there are two owners and one more for the bypass', owners.length === 2 && also.length === 1);
owners.forEach((email, i) => {
  ok(`owner ${i + 1} gives access and may bypass, however the address is typed`, rulesFor({ email: ' ' + email.toUpperCase(), admin: true }).gives && rulesFor({ email, admin: true }).bypass);
  ok(`owner ${i + 1} gives none while not an admin (the database would refuse it)`, !rulesFor({ email, admin: false }).gives);
});
also.forEach(email => ok('the added person may bypass, but gives no access even as an admin', rulesFor({ email, admin: true }).bypass && !rulesFor({ email, admin: true }).gives));
ok('another admin: neither', !rulesFor({ email: 'admin@example.com', admin: true }).gives && !rulesFor({ email: 'admin@example.com', admin: true }).bypass);
ok('the tick gives the bypass and nothing else', rulesFor({ email: 'a@example.com', noEntryRecv: true }).bypass && !rulesFor({ email: 'a@example.com', admin: true, noEntryRecv: true }).gives);
ok('nobody signed in: neither', !rulesFor({}).gives && !rulesFor({}).bypass);

const AUTH = read('core/auth.js');
ok('sign-in reads the tick from the person\'s record, and being an admin never sets it', /ME\.noEntryRecv = d\.noEntryRecv === true;/.test(AUTH) && (AUTH.match(/ME\.noEntryRecv =/g) || []).length === 1);
const PIN = read('vendors/portal/phone-pin.js');
const bodyOf = (src, head) => src.slice(src.indexOf(head), src.indexOf('\n}', src.indexOf(head)));
ok('linking or making a vendor login asks it first', ['async function pinLink(', 'async function pinGrant('].every(h => /if \(!mayGiveAccess\(\)\) return ACCESS_NOT_YOURS;/.test(bodyOf(PIN, h))));
ok('so does mapping every vendor at once', /\$\('voSync'\)\.onclick = async \(\) => \{\n  if \(!mayGiveAccess\(\)\)/.test(read('vendors/portal/vendor-portal.js')));

/* THE TEST ERP takes access from the new database, which does not know this tick: it must come from the Firebase record. Made-up people. */
async function testSignIn(rows, record) {
  const said = [];
  const env = { window: {}, location: { hostname: 'localhost' }, localStorage: { getItem: () => null }, console: { warn: m => said.push(m) }, db: {}, doc: (_db, list, id) => list + '/' + id,
    getDoc: async () => { if (record instanceof Error) throw record; return { exists: () => !!record, data: () => record }; },
    fetch: async () => ({ ok: true, text: async () => JSON.stringify(rows) }) };
  const src = read('core/access-shadow.js');
  const page = new Function(...Object.keys(env), src.slice(0, src.indexOf('/** Called once after sign-in')) + '\nreturn { accessFromSupabase, ASH_RIGHTS };')(...Object.values(env));
  return { said, rights: page.ASH_RIGHTS, rec: await page.accessFromSupabase({ email: 'a@example.com', getIdToken: async () => 'made-up' }) };
}
async function testErpChecks() {
  const row = (item_key, is_admin = false) => ({ item_key, is_admin });
  for (const [who, rows] of [['a person with no Setup page', [row('erp:ord')]], ['an admin', [row('erp:ord', true)]]]) {
    ok(`test ERP: ${who} who is ticked may bypass`, (await testSignIn(rows, { noEntryRecv: true })).rec.noEntryRecv === true);
    ok(`test ERP: ${who} who is not ticked may not`, (await testSignIn(rows, {})).rec.noEntryRecv === false && (await testSignIn(rows, null)).rec.noEntryRecv === false);
  }
  const unread = await testSignIn([row('erp:ord')], new Error('no answer'));
  ok('test ERP: record not read: signed in, no tick, and the console says why', unread.rec.replTabs.join() === 'ord' && unread.rec.noEntryRecv === false && unread.said.length === 1 && /not ticked/.test(unread.said[0]));
  ok('test ERP: the comparison leaves the tick out, as the new database cannot answer it', !unread.rights.includes('noEntryRecv'));
}

/* PLACING A PRINTER ORDER LINKS NO LOGIN (1 Jan): it used to write the vendor's sign-in address, and wiped the phone beside it. Made-up vendor. */
const cutOf = (f, from) => { const s = read(f), i = s.indexOf(from); return s.slice(i, s.indexOf('\n}\n', i) + 3); };
async function orderSaves(src, call, rows) {
  const puts = {}, VO = { rows, map: { V1: { email: 'linked@example.com', phone: '9000000001', name: 'Old name' } } };
  const env = { puts, VO, VOF: { kind: 'cut', service: 'Block print', lines: [{ kind: 'cut', sku: 'S1', qty: 2 }] }, $: id => (/^(voMsg|vrqMsg)$/.test(id) ? {} : null), prOn: () => false, ME: { email: 'ppc@example.com' }, FLOW_ON: false, PTG_ALL: [], SOX: { rows: [] }, console,
    VRQ: { rows: [{ id: 'R1', status: 'pending', vendorCode: 'V1', orderType: 'cut', lines: [{ sku: 'S1', qty: 2 }] }] }, vrqOf: () => env.VRQ.rows[0], vrqCanApprove: () => true, vrqWrite: async () => '', renderVrq() {}, lineHoldOn: () => false,
    prSvc: () => null, voAllVendors: () => [{ code: 'V1', name: 'New name', email: 'Other@Example.com' }], voDraftPrinting: () => false, voIsPrinting: () => false, voCustomRecs: () => ({}), voLines: r => r.lines, voServiceOf: () => 'Block print',
    voNewOrderNo: () => 'VPO-1', voTodayDMY: () => '01/01/2027', voStampOrders: l => l, flowOwnedIn: () => [], ptNeed: async () => {}, ptPut: async (p, v) => { puts[p] = v; }, renderVo() {}, nf: String,
    srvOn: () => true, srvNote() {}, srvTry: async (_n, _ask, writes) => { env.listed = writes(); } };
  const er = await new Function(...Object.keys(env), src + '\nreturn ' + call + ';')(...Object.values(env)).catch(e => String(e));
  return { er, puts, VO, listed: env.listed || {} };
}
async function vendorLoginChecks() {
  for (const [say, src, call] of [['placing a printer order', cutOf('orders/reserve.js', 'async function voPlace('), 'voPlace({ code: "V1", channel: "Amazon" })'],
    ['approving a request for one', cutOf('vendors/orders/vendor-order-requests.js', 'async function vrqApprove('), 'vrqApprove("R1", {})']]) {
    const { er, puts, VO, listed } = await orderSaves(src, call, []), on = o => Object.keys(o).filter(p => p.startsWith('pt_vendorMap'));
    ok(`${say} saves the vendor's name only, no sign-in address`, er === '' && on(puts).join() === 'pt_vendorMap/V1/name' && puts['pt_vendorMap/V1/name'] === 'New name');
    ok('…the login and phone on the list stay as they were', JSON.stringify(VO.map.V1) === JSON.stringify({ email: 'linked@example.com', phone: '9000000001', name: 'New name' }) && VO.rows.length === 1);
    ok('…and the server comparison lists that same save', on(listed).join() === 'pt_vendorMap/V1/name' && listed['pt_vendorMap/V1/name'] === 'New name');
  }
  const { er, VO } = await orderSaves(cutOf('orders/reserve.js', 'async function voPlace('), 'voPlace({ code: "V1", channel: "Amazon" })', null);
  ok('a list of printer orders that is not read does not become a list of this one order', er === '' && VO.rows === null);

  const masterRow = async gives => { const env = { ptNeed: async () => {}, PTG_MASTER: [], VO: { rows: [], map: {} }, voAllVendors: () => [{ code: 'V1', _key: 'k', name: 'Firm', phone: '9000000001', email: 'a@example.com' }], VENDOR_CATS: [], esc: String, vpPhone: v => String(v || ''),
      vmReal: () => true, vmValid: () => true, pinWhyNoLogin: () => '', pinCanLink: () => true, mayGiveAccess: () => gives, ME: { admin: true }, vmNextCode: () => 'V2', vmSave() {}, $: () => null, html: '', ptOpenDialog: d => { env.html = d.html; } };
    await new Function(...Object.keys(env), cutOf('vendors/portal/vendor-master.js', 'async function vmOpen(') + '\nreturn vmOpen();')(...Object.values(env)); return env.html; };
  const owner = await masterRow(true), other = await masterRow(false);
  ok('the vendor list offers Set up and Link email to an owner', /data-pin="V1"/.test(owner) && /data-pinlink="V1"/.test(owner));
  ok('…another admin sees who does it, and no button', !/data-pin/.test(other) && /class="muted">Ravi or Deepak sets this up</.test(other));
}

ok('an account with no screen open has no bypass, not even by its name or its tick', [{ email: 'vikas.mahawar@thefabricrush.com' }, { email: 'deepak@ridhihome.com' }, { email: 'x@y.z', noEntryRecv: true }]
  .every(me => !rulesFor(Object.assign({ tabs: [] }, me)).bypass && rulesFor(me).bypass));
console.log('== a retired screen opens nothing ==');
{
  const auth = read('core/auth.js'), from = auth.indexOf('const sectionsChosen'), part = auth.slice(from, auth.indexOf('let AUTH_SEEN'));
  const every = new Function(part + '; return opensEverySection;')();
  ok('an old account with nothing ever chosen still opens every section', every({ repl: true }) && every({ repl: true, replTabs: [] }));
  ok('only a retired screen ticked: not every section', !every({ repl: true, replTabs: ['india'] }) && !every({ repl: true, replTabs: ['cx'] }));
  ok('no ERP access: nothing', !every({ repl: false }) && !every({}));
  ok('sign-in asks exactly this', auth.includes('ME.tabs = opensEverySection(d) ? REPL_TABS.slice() : rt;'));
}

testErpChecks().catch(e => ok('test ERP checks ran: ' + e.message, false))
  .then(vendorLoginChecks).catch(e => ok('vendor login checks ran: ' + e.message, false)).then(() => {
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
});
