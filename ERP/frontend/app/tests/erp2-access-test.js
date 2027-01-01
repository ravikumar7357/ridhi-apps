/* WHO THE OLD MASTER DATABASE OPENS FOR, AND THE TICKED SETUP SCREENS ON THE TEST ERP (review, 31 Dec). Made-up people, no network.
 *   node tests/erp2-access-test.js
 *   APP=<a folder like src/app holding broken copies> node tests/erp2-access-test.js   (the teeth check) */
const fs = require('fs'), path = require('path');
const APP = process.env.APP || path.join(__dirname, '..', 'src', 'app');
const read = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (info ? ' -- ' + info : '')); } };

function person(me) {
  const opened = [];
  const env = { $: () => null, localStorage: { getItem: () => '1' }, spIsVendor: () => false, ME: Object.assign({ admin: false, tabs: ['pmdb', 'mst'] }, me),
    showTab: tab => opened.push(tab), fmSetView: v => opened.push('view ' + v), vmOpen: () => opened.push('printers') };
  const app = new Function(...Object.keys(env), read('masters/erp2-pages.js') + '\nreturn { erp2OpenOld, erp2OldScreen };')(...Object.values(env));
  return Object.assign(app, { opened });
}
const refusal = ask => ask.then(() => '', e => e.message);

/* the test ERP's sign-in: `rows` from the new database, `record` from Firebase */
async function signIn(rows, record) {
  const asked = [], env = { window: {}, location: { hostname: 'localhost' }, localStorage: { getItem: () => null }, console: { warn: () => asked.push('said so') }, db: {},
    doc: (_db, list, id) => list + '/' + id, getDoc: async at => { asked.push(at); if (record instanceof Error) throw record; return { exists: () => !!record, data: () => record }; },
    fetch: async () => ({ ok: true, text: async () => JSON.stringify(rows) }) };
  const src = read('core/access-shadow.js');
  const ask = new Function(...Object.keys(env), src.slice(0, src.indexOf('/** Called once after sign-in')) + '\nreturn accessFromSupabase;')(...Object.values(env));
  return { asked, rec: await ask({ email: 'Demo@example.com', getIdToken: async () => 'made-up' }) };
}
const holds = (...keys) => keys.map(k => ({ item_key: k, is_admin: false }));

(async () => {
  console.log('== the old Master Database ==');
  let p = person({ setupScreens: ['greige-rfd'] });
  ok('ticked for fabrics alone: refused, with what to ask for', /not been given.*Vendors/.test(await refusal(p.erp2OpenOld('fabrics'))) && !p.opened.length, p.opened.join());
  ok('nor through another way in', p.erp2OldScreen() === false && !p.opened.length);
  p = person({ setupScreens: ['sku', 'recipe', 'greige-rfd'] });
  ok('one of the four missing is enough', /not been given/.test(await refusal(p.erp2OpenOld('fabrics'))));
  p = person({ setupScreens: ['sku', 'recipe', 'greige-rfd', 'vendors'] });
  ok('all four ticked: opens', (await refusal(p.erp2OpenOld('fabrics'))) === '' && p.opened.join() === 'pmdb,view fabric', p.opened.join());
  p = person({});
  ok('no list of ticks: opens as before', (await refusal(p.erp2OpenOld('fabrics'))) === '');
  p = person({ admin: true, setupScreens: ['sku'] });
  ok('an admin opens it', (await refusal(p.erp2OpenOld('fabrics'))) === '');
  p = person({ setupScreens: ['vendors'] });
  ok('the printers\' window is not part of it', (await refusal(p.erp2OpenOld('printers'))) === '' && p.opened.join() === 'printers');

  console.log('== the test ERP ==');
  let s = await signIn(holds('erp:pmdb', 'erp:ord'), { setupScreens: ['sku'] });
  ok('carries the ticked screens', JSON.stringify(s.rec.setupScreens) === '["sku"]' && s.asked.join() === 'perms/demo@example.com', JSON.stringify([s.rec, s.asked]));
  s = await signIn(holds('erp:ord'), { setupScreens: ['sku'] });
  ok('a person with no Setup page: the record is read once, its Setup screens are not carried', s.asked.length === 1 && s.rec.setupScreens === undefined && s.rec.replTabs.join() === 'ord');
  s = await signIn(holds('erp:mst'), new Error('no answer'));
  ok('unreadable: the sign-in goes on and the console says so', !!s.rec && s.rec.setupScreens === undefined && s.asked.includes('said so'));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL ' + (e.stack || e)); process.exit(1); });
