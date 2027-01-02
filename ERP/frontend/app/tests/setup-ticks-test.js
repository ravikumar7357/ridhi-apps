/* ACCESS · ONE TICK PER SETUP SCREEN (Ravi, 30 Dec: "change the access page according to the new masters page").
 * The Access page itself (core/access-design.js) run on a stub page, with what it writes caught in memory. Made-up people.
 *   node tests/setup-ticks-test.js
 *   ACX=<broken copy of access-design.js> PAGES=<broken erp2-pages.js> node tests/setup-ticks-test.js   (the teeth check)
 * What must hold: with the new pages off the page offers Master Database and Masters as before and never loses setupScreens;
 * with them on it offers the six screens, stores the two keys as before plus setupScreens only when a key opens less than all,
 * and roles, copies and matching follow the ticks. Sellora is left as it was (Ravi, 30 Dec), so a save there drops the list. */
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '..', 'src', 'app');
const read = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const ACX = read(process.env.ACX || path.join(APP, 'core', 'access-design.js'));
const PAGES = read(process.env.PAGES || path.join(APP, 'masters', 'erp2-pages.js'));
const MENU = read(path.join(APP, 'masters', 'erp2-menu.js'));

let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (d ? ' -- ' + d : '')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const settle = () => new Promise(done => setImmediate(done));

const EXPOSED = 'acxWrite, acxSaveRoles, personAccess, roleAccess, sameAccess, withOther, accessBlocks, openAddRole, openDrawer, acxTickBypass, state: () => S';
const anyElement = () => ({ value: '', innerHTML: '', textContent: '', open: false, classList: { add() {}, remove() {}, toggle() {} },
  addEventListener() {}, setAttribute() {}, querySelector: () => anyElement(), querySelectorAll: () => [], focus() {}, close() {}, showModal() {} });
/* An element the page asks for by id stays the same one, so a test can fill a box in and press a button. `ticked` = boxes ticked in it. */
function keptElement() {
  const found = {};
  return Object.assign(anyElement(), { ticked: [], querySelector: at => (found[at] = found[at] || anyElement()), querySelectorAll() { return this.ticked; } });
}

/* One Access page: `on` is the new pages' switch, `source` the page file, `saved` the roles in config/accessRoles. */
async function open({ on = true, people = [], saved = null, source = ACX, side = 'erp', owner = true, agrees = true } = {}) {
  const writes = {}, mirrored = {}, els = {};
  const byId = id => (els[id] = els[id] || keptElement());
  const document = { getElementById: byId, addEventListener() {}, createElement: anyElement };
  const g = {
    ACX_SIDE: side, document, ME: { email: 'admin@example.com', admin: true }, mayGiveAccess: () => owner,
    ACCESS_OWNERS: ['owner@example.com'], BYPASS_ALSO: ['also@example.com'], FACTORY_SECTIONS: ['pmdb', 'mst', 'ord'],
    spIsVendor: () => false, $: () => null, localStorage: { getItem: k => (k === 'erp2Setup' ? (on ? '1' : '0') : null) },
    doc: (_db, coll, id) => coll + '/' + id, db: {}, serverTimestamp: () => 'now', toast() {}, window: {}, confirm: () => agrees,
    getDoc: async () => ({ exists: () => !!saved, data: () => ({ roles: saved }) }),
    fsSetDoc: async (at, data) => { writes[at] = JSON.parse(JSON.stringify(data)); }, setDoc: async (at, data) => { writes[at] = JSON.parse(JSON.stringify(data)); }, permMirror: async (email, rec) => { mirrored[email] = rec; },
    loadAccessList: async () => {}, setTimeout: () => 0, clearTimeout() {},
  };
  const marker = '\n  return async rows => {';
  if (!source.includes(marker)) throw new Error('the page no longer ends the way this test reads it');
  const code = PAGES + '\n' + MENU + '\n' + source.replace(marker, '\n  api = { ' + EXPOSED + ' };' + marker)
    + '\nconst mount = acxBoot();\nreturn { mount, api: () => api };';
  const made = new Function(...Object.keys(g), 'let api;\n' + code)(...Object.values(g));
  await made.mount(people);
  return Object.assign(made.api(), { writes, mirrored, el: id => byId('acx-' + id), record: email => writes['perms/' + email] });
}
const person = (extra) => Object.assign({ email: 'a@example.com', replTabs: ['ord', 'pmdb', 'mst'] }, extra);
const SIX = ['sku', 'recipe', 'greige-rfd', 'vendors', 'accessories', 'company'];
const tick = s => 'screen:' + s;
const boxes = erp => ({ admin: false, sellora: [], erp, rights: [] });
const EMAIL = 'a@example.com';

(async () => {
  console.log('== switch off: the page as before ==');
  let x = await open({ on: false, people: [person({ setupScreens: ['sku', 'company'] })] });
  let html = x.accessBlocks(boxes(['pmdb']), { editing: true });
  ok('Master Database and Masters are the two Setup boxes', /value="pmdb"/.test(html) && /value="mst"/.test(html) && !/value="screen:/.test(html));
  await x.acxWrite(EMAIL, boxes(['ord', 'pmdb', 'mst']), '__special');
  ok('a save keeps the list of screens', same(x.record(EMAIL).setupScreens, ['sku', 'company']), JSON.stringify(x.record(EMAIL)));
  await x.acxWrite('new@example.com', boxes(['pmdb']), '__special');
  ok('a new person gets no list of screens', !('setupScreens' in x.record('new@example.com')));
  const role = { acc: { custom: { name: 'Clerk', dept: 'corporate', group: 'Management' }, access: { admin: false, sellora: [], erp: ['pmdb'], rights: [], setupScreens: ['recipe'] } } };
  x = await open({ on: false, saved: role, people: [person({ replTabs: ['pmdb'] })] });
  ok('a person is matched to a role on the two keys, as before', x.state().people[0].role !== null);
  await x.acxSaveRoles();
  ok('saving the roles keeps a role\'s list', same(x.writes['config/accessRoles'].roles.acc.access.setupScreens, ['recipe']));
  ok('editing a role\'s boxes keeps its list', same(x.withOther(boxes(['ord']), x.roleAccess({ key: 'acc' })).setupScreens, ['recipe']));

  console.log('== who gives access (Ravi, 1 Jan) ==');
  x = await open({ owner: false, people: [person({})] });
  const refused = await x.acxWrite(EMAIL, boxes(['ord']), '').then(() => '', e => e.message);
  const noRoles = await x.acxSaveRoles().then(() => '', e => e.message);
  ok('an admin who is not an owner saves no person and no role', /only Ravi or Deepak/.test(refused) && /only Ravi or Deepak/.test(noRoles) && !Object.keys(x.writes).length, refused);
  x = await open({ people: [person({})] });
  await x.acxWrite(EMAIL, { admin: false, sellora: [], erp: ['ord'], rights: ['noEntryRecv'] }, '');
  ok('an owner gives "Receive without printer\'s entry", and it goes to both copies', x.record(EMAIL).noEntryRecv === true && x.mirrored[EMAIL].noEntryRecv === true);
  ok('the tick is offered by name', /value="noEntryRecv"/.test(x.accessBlocks(boxes([]), { editing: true })));
  ok('an admin is not shown as holding it unless it was ticked for them', !x.personAccess({ email: EMAIL, admin: true }).rights.includes('noEntryRecv')
    && x.personAccess({ email: EMAIL, admin: true }).rights.includes('bdReport') && x.personAccess({ email: EMAIL, admin: true, noEntryRecv: true }).rights.includes('noEntryRecv'));

  console.log('== an admin and "Receive without printer\'s entry" (Ravi, 1 Jan) ==');
  const tickOf = (page, email) => { page.openDrawer({ kind: 'person', email }); return (page.el('drawerBody').innerHTML.match(/<input[^>]*id="acx-bypassTick"[^>]*>/) || [''])[0]; };
  const press = async (page, on) => { page.el('bypassTick').checked = on; await page.el('bypassTick').onchange(); };
  const admin = extra => person(Object.assign({ admin: true, accessRole: 'owneradmin', setupScreens: ['sku'], tabs: ['x'], somethingNew: 7 }, extra));
  for (const [where, accessRole] of [['in an admin role', 'owneradmin'], ['in Special cases', '__special']]) {
    x = await open({ people: [admin({ accessRole })] });
    const box = tickOf(x, EMAIL);
    ok(`an admin ${where} shows the tick, empty and open to an owner`, !!box && !/checked|disabled/.test(box), box);
    await press(x, true);
    const { at, by, ...saved1 } = x.record(EMAIL);
    const { email, ...before } = admin({ accessRole });
    ok('…ticking it changes that one thing and keeps the rest, in both copies', same(Object.entries(saved1).sort(), Object.entries({ ...before, noEntryRecv: true }).sort()) && x.mirrored[EMAIL].noEntryRecv === true, JSON.stringify(saved1));
    await x.acxTickBypass(EMAIL, true);
    ok('…and doing it twice saves the same', same({ ...x.record(EMAIL) }, { ...saved1, at, by }));
  }
  x = await open({ people: [admin({ noEntryRecv: true })] });
  ok('a ticked admin is shown ticked', /checked/.test(tickOf(x, EMAIL)));
  await press(x, false);
  ok('…and it can be taken away', x.record(EMAIL).noEntryRecv === false && x.record(EMAIL).admin === true);
  x = await open({ agrees: false, people: [admin()] });
  tickOf(x, EMAIL); await press(x, true);
  ok('Cancel saves nothing', !Object.keys(x.writes).length);
  x = await open({ owner: false, people: [admin()] });
  const notOwner = await x.acxTickBypass(EMAIL, true).then(() => '', e => e.message);
  ok('another admin sees it locked and cannot save it', /disabled/.test(tickOf(x, EMAIL)) && !x.el('bypassTick').onchange && /only Ravi or Deepak/.test(notOwner) && !Object.keys(x.writes).length);
  x = await open({ people: [person(), admin({ email: 'owner@example.com' }), person({ email: 'also@example.com' })] });
  for (const email of ['owner@example.com', 'also@example.com']) {
    const box = tickOf(x, email);
    ok(`${email} holds it by email: ticked, locked and said so`, /checked/.test(box) && /disabled/.test(box) && /goes with their email address/.test(x.el('drawerBody').innerHTML), box);
  }
  ok('anybody else has it among their boxes only', tickOf(x, EMAIL) === '');
  x = await open({ side: 'sellora', people: [admin()] });
  ok('Sellora\'s page does not show it', tickOf(x, EMAIL) === '');

  console.log('== an admin in Special cases has no boxes to edit ==');
  x = await open({ people: [admin({ accessRole: '__special' }), person({ email: 'b@example.com', accessRole: '__special' })] });
  x.openDrawer({ kind: 'person', email: EMAIL });
  ok('Edit boxes is not offered for an admin', !/data-edit/.test(x.el('drawerFoot').innerHTML));
  x.openDrawer({ kind: 'person', email: EMAIL, editing: true });
  ok('…nor opened another way', !/data-save/.test(x.el('drawerFoot').innerHTML));
  const noBoxes = await x.acxWrite(EMAIL, boxes([]), '__special').then(() => '', e => e.message);
  ok('…and saving boxes for one is refused', /is an admin/.test(noBoxes) && !Object.keys(x.writes).length, noBoxes);
  x.openDrawer({ kind: 'person', email: 'b@example.com' });
  ok('everybody else there still has Edit boxes', /data-edit/.test(x.el('drawerFoot').innerHTML));
  await x.acxWrite(EMAIL, boxes(['ord']), 'acc');
  ok('an admin can still be moved to an ordinary role', x.record(EMAIL).admin === false);

  console.log('== switch off: giving a role gives the role\'s screens ==');
  x = await open({ on: false, saved: role, people: [person({ replTabs: ['pmdb'], setupScreens: ['sku'] })] });
  await x.acxWrite('new@example.com', x.roleAccess({ key: 'acc' }), 'acc');
  ok('a new person gets the narrowed role\'s list', same(x.record('new@example.com').setupScreens, ['recipe']), JSON.stringify(x.record('new@example.com')));
  await x.acxWrite(EMAIL, x.roleAccess({ key: 'acc' }), 'acc');
  ok('an existing person\'s list is replaced by the role\'s', same(x.record(EMAIL).setupScreens, ['recipe']), JSON.stringify(x.record(EMAIL)));
  await x.acxWrite(EMAIL, boxes(['pmdb']), 'acc');
  ok('a role with no list clears the old one', !('setupScreens' in x.record(EMAIL)), JSON.stringify(x.record(EMAIL)));

  console.log('== switch off: Add role, started from a narrowed role ==');
  x = await open({ on: false, saved: role });
  x.openAddRole('corporate');
  await x.el('arCopy').onchange({ target: { value: 'acc' } });
  x.el('arName').value = 'Second clerk'; x.el('arDept').value = 'corporate'; x.el('arGroup').value = 'Management';
  x.el('arBoxes').ticked = [{ dataset: { kind: 'erp' }, value: 'pmdb' }];
  x.el('modalFoot').querySelector('[data-save]').onclick();
  await settle();
  const added = Object.values(x.writes['config/accessRoles'].roles).find(r => r.custom && r.custom.name === 'Second clerk');
  ok('the new role keeps the copied role\'s list', !!added && same(added.access.setupScreens, ['recipe']), JSON.stringify(added));

  console.log('== switch on: six ticks ==');
  x = await open({ people: [person()] });
  html = x.accessBlocks(x.personAccess(person()), { editing: true });
  ok('one box per screen, under the panel\'s names, and no box for the two keys', SIX.every(s => html.includes('value="screen:' + s + '"'))
    && /Greige and RFD fabric/.test(html) && /Company details/.test(html) && !/value="(pmdb|mst)"/.test(html));
  ok('a record with no list shows every screen of its keys ticked', same(x.personAccess(person()).erp, ['ord', ...SIX.map(tick)]));
  ok('and only those of the key it holds', same(x.personAccess(person({ replTabs: ['mst'] })).erp, [tick('accessories'), tick('company')]));
  ok('a record with a list shows just those ticked', same(x.personAccess(person({ setupScreens: ['recipe', 'company'] })).erp, ['ord', tick('recipe'), tick('company')]));
  ok('the whole-ERP record ticks all six', SIX.every(s => x.personAccess({ email: 'b@example.com', repl: true }).erp.includes(tick(s))));

  console.log('== what a save stores ==');
  await x.acxWrite(EMAIL, boxes(['ord', tick('recipe'), tick('company')]), '__special');
  let rec = x.record(EMAIL);
  ok('one tick of a pair keeps its key', same(rec.replTabs, ['ord', 'pmdb', 'mst']), JSON.stringify(rec.replTabs));
  ok('the ticked screens are stored', same(rec.setupScreens, ['recipe', 'company']), JSON.stringify(rec.setupScreens));
  ok('the database copy gets the two keys', same(x.mirrored[EMAIL].replTabs, ['ord', 'pmdb', 'mst']));
  await x.acxWrite(EMAIL, boxes(['ord', tick('accessories'), tick('company')]), '__special');
  rec = x.record(EMAIL);
  ok('unticking a whole pair removes its key', same(rec.replTabs, ['ord', 'mst']) && !('setupScreens' in rec), JSON.stringify(rec));
  await x.acxWrite(EMAIL, boxes(['ord', ...SIX.map(tick)]), '__special');
  ok('all ticked is stored as before', same(x.record(EMAIL).replTabs, ['ord', 'pmdb', 'mst']) && !('setupScreens' in x.record(EMAIL)));
  await x.acxWrite(EMAIL, boxes(['ord']), '__special');
  ok('none ticked leaves neither key', same(x.record(EMAIL).replTabs, ['ord']));
  x = await open({ people: [person({ admin: true, setupScreens: ['sku'] })] });
  await x.acxWrite(EMAIL, { admin: true, sellora: [], erp: [], rights: [] }, 'owneradmin');
  ok('an admin\'s record is left as it was', same(x.record(EMAIL).replTabs, ['ord', 'pmdb', 'mst']) && same(x.record(EMAIL).setupScreens, ['sku']));

  console.log('== roles, copies and matching ==');
  x = await open({ saved: role, people: [person({ replTabs: ['pmdb'], setupScreens: ['recipe'] }), person({ email: 'b@example.com', replTabs: ['pmdb'] })] });
  const who = email => x.state().people.find(p => p.email === email);
  ok('a person with the role\'s screens is in the role', who(EMAIL).role === 'acc', JSON.stringify(who(EMAIL)));
  ok('a person with more screens of the same key is not', who('b@example.com').role !== 'acc');
  await x.acxWrite('c@example.com', x.roleAccess({ key: 'acc' }), 'acc');
  ok('giving the role gives its screens', same(x.record('c@example.com').replTabs, ['pmdb']) && same(x.record('c@example.com').setupScreens, ['recipe']));
  await x.acxSaveRoles();
  const stored = x.writes['config/accessRoles'].roles.acc.access;
  ok('a role is saved with the keys and its list', same(stored.erp, ['pmdb']) && same(stored.setupScreens, ['recipe']), JSON.stringify(stored));
  ok('no tick name reaches the saved roles', !JSON.stringify(x.writes).includes('screen:'));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL ' + (e.stack || e)); process.exit(1); });
