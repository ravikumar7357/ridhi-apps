// node make.js <Pricing-App dir> — the real public/index.html with Firebase → /fb.js and a module-scope hook (window.__H) for the driver;
// the TABLECLOTH template fixture as tpl.xlsm; the competitors of create-mix-test.js as fix.json.
const fs = require('fs'), path = require('path');
const APP = path.resolve(process.argv[2]), H = __dirname;
let h = fs.readFileSync(path.join(APP, 'public/index.html'), 'utf8');
const n0 = (h.match(/https:\/\/www\.gstatic\.com\/firebasejs\/10\.12\.0\/firebase-(app|auth|firestore)\.js/g) || []).length;
h = h.replace(/https:\/\/www\.gstatic\.com\/firebasejs\/10\.12\.0\/firebase-(app|auth|firestore)\.js/g, '/fb.js');
const mi = h.indexOf('<script type="module">'), end = h.indexOf('</script>', mi);
if (mi < 0 || end < 0) throw new Error('module script not found');
h = h.slice(0, end) + '\n;window.__H = c => eval(c);\n' + h.slice(end);
fs.writeFileSync(path.join(H, 'index.html'), h);
const { tablecloth2 } = require(path.join(APP, 'tests/tablecloth2-fixture.js'));
fs.writeFileSync(path.join(H, 'tpl.xlsm'), Buffer.from(tablecloth2({ brands: ['Ridhi'] })));
// the competitors: the same five as tests/create-mix-test.js (copied from its text)
const t = fs.readFileSync(path.join(APP, 'tests/create-mix-test.js'), 'utf8');
const a = t.indexOf('const SAME = '), b = t.indexOf('const FIVE = ');
const COMP = new Function(t.slice(a, b) + '\nreturn COMP;')();
fs.writeFileSync(path.join(H, 'fix.json'), JSON.stringify(COMP));
console.log('index.html', Math.round(h.length / 1024), 'KB; firebase imports replaced:', n0, '; competitors:', Object.keys(COMP).length);
