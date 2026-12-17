/* ============================================================================
   PACKING LIST + BOX LABELS

   The same shape as the Pillow Tracker's, deliberately: one list = a set of BOXES, a box = a set of
   ITEMS, and every weight is worked out rather than typed. Two people looking at the two apps should
   not have to learn two models, and a packing list moved between them should still add up.

     { id, date, invoice, title, account, status, pkgWt, volDiv,
       boxes: [ { n, L, W, H, grossWtOverride?, items: [ {desc, sku, material, size, qty, perPcsWt} ] } ] }

   What is different here: the boxes are IMPORTED from a file rather than typed box by box. That is
   the whole reason this exists, so the reader is the part that has to be careful \u2014 see pkMatch.
   ============================================================================ */
let PK = [], PK_LOADED = false, PK_EDIT = null, PK_STAGED = null, PK_LBL = null;
const PK_LS = 'repl.pk.label.v1';

const pkNum = v => { const n = Number(String(v == null ? '' : v).replace(/[, ]/g, '')); return isFinite(n) ? n : 0; };
const pkToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const pkId = () => 'PK' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1e4).toString(36).toUpperCase();

/* Every figure on a box, from the two the person actually knows: how many, and what one piece weighs.
 * A typed GROSS wins where it exists \u2014 that one comes off a scale, and a scale beats arithmetic. */
function pkCalc(b, pkgWt, volDiv) {
  const qty = (b.items || []).reduce((s, it) => s + pkNum(it.qty), 0);
  const net = (b.items || []).reduce((s, it) => s + pkNum(it.qty) * pkNum(it.perPcsWt), 0);
  const autoGross = net + pkNum(pkgWt);
  const ov = b.grossWtOverride;
  const gross = (ov !== undefined && ov !== '' && ov !== null && pkNum(ov) > 0) ? pkNum(ov) : autoGross;
  const vol = (pkNum(b.L) * pkNum(b.W) * pkNum(b.H)) / (pkNum(volDiv) || 5000);
  const cbm = (pkNum(b.L) * pkNum(b.W) * pkNum(b.H)) / 1000000;
  return { qty, net, gross, autoGross, vol, cbm };
}
function pkTotals(p) {
  const t = { boxes: (p.boxes || []).length, qty: 0, net: 0, gross: 0, vol: 0, cbm: 0 };
  (p.boxes || []).forEach(b => {
    const c = pkCalc(b, p.pkgWt, p.volDiv);
    t.qty += c.qty; t.net += c.net; t.gross += c.gross; t.vol += c.vol; t.cbm += c.cbm;
  });
  return t;
}

/* Whose name goes on the sheet and on the stamp. The Pillow original hardcodes RIDHI; here there
 * are two brands, and a CPC consignment stamped RIDHI is a customs document with the wrong exporter
 * on it. Read off the list itself, and RIDHI when nothing says otherwise — which is the Pillow case. */
let PK_HOUSE = 'RIDHI';
const pkHouseOf = p => (/cpc/i.test(((p && p.account) || '') + ' ' + ((p && p.title) || '')) ? 'CPC' : 'RIDHI');

/* ---------- what a SKU brings with it ----------
 *
 * THE POINT OF THE WHOLE FEATURE: a file with a SKU, a box and a quantity in it, and nothing else
 * that a person has to type. Description, size and material are facts about the PRODUCT and this app
 * already holds them; asking for them per box is how a packing list ends up describing goods that
 * are not in the box.
 *
 * The description is built the Pillow way, word for word — "Cotton {sub-category} {size}" — so a
 * sheet out of either app reads the same on a customs desk.
 *
 * PER-PIECE WEIGHT IS THE ONE THING NEITHER APP CAN LOOK UP. It is not in the Catalog tab, not in
 * the FBA report, not in the snapshot. So it lives in its own small master here, typed once per SKU
 * and remembered — exactly what Pillow does with its inventory master's perPcsWt field.
 */
let PK_WT = {}, PK_META = {}, PK_WT_LOADED = false;
async function loadPkWt() {
  if (PK_WT_LOADED) return;
  PK_WT_LOADED = true;
  try {
    const d = await getDoc(doc(db, 'repl', 'packwt'));
    PK_WT = (d.exists() && d.data().m) || {};
    PK_META = (d.exists() && d.data().d) || {};
  } catch (e) { PK_WT = {}; PK_META = {}; }   // no master yet — weights read 0, and the editor says so
}
async function savePkWt(patchM, patchD) {
  if (patchM) Object.assign(PK_WT, patchM);
  if (patchD) Object.entries(patchD).forEach(([k, v]) => { PK_META[k] = { ...(PK_META[k] || {}), ...v }; });
  const body = { by: ME.email || '', at: serverTimestamp() };
  if (patchM) body.m = patchM;
  if (patchD) body.d = patchD;
  await fsSetDoc(doc(db, 'repl', 'packwt'), body, { merge: true });
}
function pkLookupSku(sku) {
  const k = String(sku || '').trim().toUpperCase();
  if (!k) return null;
  const rmap = (typeof replRowMap === 'function') ? replRowMap() : {};
  const it = rmap[k];
  const mine = PK_META[k] || {};
  // TYPED WINS OVER THE CATALOGUE. A SKU the snapshot has never heard of otherwise describes itself
  // by its own code — and that code is what would go onto the packing list and the customs label.
  // Correcting it once here is the only way it gets fixed, so a correction must not be recomputed
  // away on the next import.
  const size = String(mine.size || (it ? it.size : '') || '').trim();
  const base = it ? String(it.subcat || '').trim() : '';
  let desc = String(mine.desc || '').trim();
  if (!desc && base) { desc = 'Cotton ' + base; if (size) desc += ' ' + size; }
  return { desc, size, material: '100% COTTON', perPcsWt: pkNum(PK_WT[k]), known: !!it || !!mine.desc };
}

/* ---------- reading the file ----------
 *
 * A .xlsx IS A ZIP OF XML, and the browser can already do both halves. Written out rather than
 * pulled from a CDN: this app loads no external scripts, and a whole spreadsheet library is a large
 * thing to inline for the one job of reading a sheet of rows. Only what is needed is here.
 */
const PK_TD = new TextDecoder();
async function pkInflate(buf) {
  const ds = new DecompressionStream('deflate-raw');
  return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(ds)).arrayBuffer());
}
/* Reads the CENTRAL DIRECTORY, not the local headers: a local header may say "the sizes follow the
 * data" and then its own size fields read as zero, which produces an empty file and no error. */
async function pkUnzip(bytes, want) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 66000; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('That does not look like a .xlsx file (no zip directory in it).');
  const count = dv.getUint16(end + 10, true);
  let p = dv.getUint32(end + 16, true);
  const out = {};
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    const name = PK_TD.decode(bytes.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    if (!want(name)) continue;
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    const raw = bytes.subarray(start, start + csize);
    out[name] = method === 0 ? raw : await pkInflate(raw);
  }
  return out;
}
const PK_TE = new TextEncoder();
/* Every entry in the file, with its compressed bytes kept as they are — so anything this app does
 * not change can be written back exactly as Amazon wrote it. */
async function pkZipEntries(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 66000; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('That does not look like a .xlsx file (no zip directory in it).');
  const count = dv.getUint16(end + 10, true);
  let p = dv.getUint32(end + 16, true);
  const out = [];
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true);
    const time = dv.getUint16(p + 12, true), date = dv.getUint16(p + 14, true);
    const crc = dv.getUint32(p + 16, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const attrIn = dv.getUint16(p + 36, true), attrEx = dv.getUint32(p + 38, true);
    const lho = dv.getUint32(p + 42, true);
    const name = PK_TD.decode(bytes.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    out.push({ name, flags, method, time, date, crc, csize, usize, attrIn, attrEx,
      data: bytes.subarray(start, start + csize) });
  }
  return out;
}
/* CRC-32, the one thing a zip cannot be written without. */
let PK_CRC_T = null;
function pkCrc32(buf) {
  if (!PK_CRC_T) {
    PK_CRC_T = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      PK_CRC_T[n] = c >>> 0;
    }
  }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = PK_CRC_T[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
async function pkDeflate(buf) {
  const cs = new CompressionStream('deflate-raw');
  return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(cs)).arrayBuffer());
}
/** The same file back, with ONE entry's contents replaced and every other byte as it was. */
async function pkZipReplace(bytes, name, text) {
  const entries = await pkZipEntries(bytes);
  const hit = entries.find(e => e.name === name);
  if (!hit) throw new Error('That template has no ' + name + ' in it.');
  const raw = PK_TE.encode(text);
  hit.data = await pkDeflate(raw);
  hit.method = 8; hit.crc = pkCrc32(raw); hit.csize = hit.data.length; hit.usize = raw.length;
  /* A data descriptor after the data would contradict the sizes we have just written. */
  hit.flags &= ~0x08;

  const parts = [], dir = [];
  let at = 0;
  entries.forEach(e => {
    const nameB = PK_TE.encode(e.name);
    const lh = new Uint8Array(30 + nameB.length);
    const d = new DataView(lh.buffer);
    d.setUint32(0, 0x04034b50, true); d.setUint16(4, 20, true); d.setUint16(6, e.flags, true);
    d.setUint16(8, e.method, true); d.setUint16(10, e.time, true); d.setUint16(12, e.date, true);
    d.setUint32(14, e.crc, true); d.setUint32(18, e.csize, true); d.setUint32(22, e.usize, true);
    d.setUint16(26, nameB.length, true); d.setUint16(28, 0, true);
    lh.set(nameB, 30);
    parts.push(lh, e.data);
    const ch = new Uint8Array(46 + nameB.length);
    const c = new DataView(ch.buffer);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
    c.setUint16(8, e.flags, true); c.setUint16(10, e.method, true);
    c.setUint16(12, e.time, true); c.setUint16(14, e.date, true);
    c.setUint32(16, e.crc, true); c.setUint32(20, e.csize, true); c.setUint32(24, e.usize, true);
    c.setUint16(28, nameB.length, true); c.setUint16(30, 0, true); c.setUint16(32, 0, true);
    c.setUint16(34, 0, true); c.setUint16(36, e.attrIn, true); c.setUint32(38, e.attrEx, true);
    c.setUint32(42, at, true);
    ch.set(nameB, 46);
    dir.push(ch);
    at += lh.length + e.data.length;
  });
  const dirAt = at;
  let dirLen = 0;
  dir.forEach(b => { parts.push(b); dirLen += b.length; });
  const eocd = new Uint8Array(22), ed = new DataView(eocd.buffer);
  ed.setUint32(0, 0x06054b50, true);
  ed.setUint16(8, entries.length, true); ed.setUint16(10, entries.length, true);
  ed.setUint32(12, dirLen, true); ed.setUint32(16, dirAt, true);
  parts.push(eocd);
  return new Blob(parts, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const pkUnesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&');
/** Column letters to a 0-based index. AA is 26, which a plain character sum gets wrong. */
function pkColIx(ref) {
  let n = 0;
  for (const c of ref.replace(/\d+/g, '')) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}
async function pkReadXlsx(bytes) {
  const files = await pkUnzip(bytes, n =>
    n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const sx = files['xl/sharedStrings.xml'] ? PK_TD.decode(files['xl/sharedStrings.xml']) : '';
  // One <si> can hold several <t> runs where the cell is part bold, part not. They join into one value.
  const shared = sx.split('<si>').slice(1).map(si => {
    let s = ''; for (const m of si.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) s += m[1];
    return pkUnesc(s);
  });
  const sheet = Object.keys(files).filter(n => n.startsWith('xl/worksheets/')).sort()[0];
  if (!sheet) throw new Error('That .xlsx has no worksheet in it.');
  const xml = PK_TD.decode(files[sheet]);
  const rows = [];
  for (const rm of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const cm of rm[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>|<c([^>]*)\/>/g)) {
      const attrs = cm[1] ?? cm[3] ?? '', body = cm[2] ?? '';
      const ref = (attrs.match(/r="([A-Z]+)\d+"/) || [])[1];
      const type = (attrs.match(/t="([^"]+)"/) || [])[1] || 'n';
      let v = '';
      if (type === 'inlineStr') { for (const t of body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) v += t[1]; v = pkUnesc(v); }
      else {
        const vm = body.match(/<v>([\s\S]*?)<\/v>/);
        v = vm ? pkUnesc(vm[1]) : '';
        if (type === 's') v = shared[Number(v)] ?? '';
      }
      // Blank cells are simply absent from the XML, so the position has to come from the reference
      // or every row after a gap shifts left by one.
      const at = ref ? pkColIx(ref) : cells.length;
      while (cells.length < at) cells.push('');
      cells[at] = v;
    }
    /* the row's own number as Excel counts it (blank rows are absent from the XML): a picture is matched to it */
    cells.r = +((rm[0].match(/^<row\b[^>]*\br="(\d+)"/) || [])[1]) || rows.length + 1;
    rows.push(cells);
  }
  return rows;
}
/** "../media/image1.png" seen from "xl/drawings/" → "xl/media/image1.png". */
function pkPathJoin(dir, t) {
  if (t.charAt(0) === '/') return t.slice(1);
  const out = [];
  (dir + t).split('/').forEach(p => { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); });
  return out.join('/');
}
/* PICTURES IN THE SHEET (Ravi, 19 Oct: "i don't have image link i have only picture"). Excel keeps a picture two ways:
 * placed over the cells (a drawing, anchored between rows — it belongs to the row its middle is in), or Insert → Pictures
 * → Place in Cell (a cell whose value points at the picture). Both come back as { row (as Excel numbers it), col, bytes, ext }. */
async function pkXlsxPictures(bytes) {
  const files = await pkUnzip(bytes, n => /^xl\/worksheets\/(_rels\/)?sheet\d+\.xml(\.rels)?$/.test(n)
    || /^xl\/drawings\/(_rels\/)?drawing\d+\.xml(\.rels)?$/.test(n) || /^xl\/media\//.test(n) || n === 'xl/metadata.xml' || /^xl\/richData\//.test(n));
  const T = n => (files[n] ? PK_TD.decode(files[n]) : '');
  const sheet = Object.keys(files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  if (!sheet) return [];
  const rels = path => {
    const dir = path.slice(0, path.lastIndexOf('/') + 1), name = path.slice(path.lastIndexOf('/') + 1), m = {};
    for (const r of T(dir + '_rels/' + name + '.rels').matchAll(/<Relationship\b[^>]*>/g)) {
      const id = (r[0].match(/\bId="([^"]+)"/) || [])[1], tg = (r[0].match(/\bTarget="([^"]+)"/) || [])[1];
      if (id && tg) m[id] = pkPathJoin(dir, tg);
    }
    return m;
  };
  const extOf = p => ((p.match(/\.([a-z0-9]+)$/i) || [])[1] || '').toLowerCase();
  const sx = T(sheet), sRels = rels(sheet), out = [];
  /* 1. placed over the cells. Row heights decide which row a picture's middle sits in. */
  const defH = +((sx.match(/<sheetFormatPr\b[^>]*\bdefaultRowHeight="([\d.]+)"/) || [])[1]) || 15;
  const hts = {};
  for (const r of sx.matchAll(/<row\b[^>]*>/g)) {
    const n = +((r[0].match(/\br="(\d+)"/) || [])[1]), h = (r[0].match(/\bht="([\d.]+)"/) || [])[1];
    if (n && h) hts[n - 1] = +h;
  }
  const tops = [0];
  const rowTop = r0 => { while (tops.length <= r0) { const i = tops.length - 1; tops.push(tops[i] + (hts[i] != null ? hts[i] : defH) * 12700); } return tops[r0]; };
  for (const dm of sx.matchAll(/<drawing\b[^>]*r:id="([^"]+)"/g)) {
    const dp = sRels[dm[1]]; if (!dp || !files[dp]) continue;
    const dx = T(dp), dRels = rels(dp);
    /* Excel writes xdr:twoCellAnchor; other tools write the same with another prefix or none — so no prefix is assumed. */
    for (const am of dx.matchAll(/<((?:\w+:)?)(twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/\1\2>/g)) {
      const a = am[0];
      const blip = (a.match(/<(?:\w+:)?blip\b[^>]*\b(?:\w+:)?embed="([^"]+)"/) || [])[1], mp = blip && dRels[blip];
      if (!mp || !files[mp]) continue;
      const pos = tag => {
        const m = a.match(new RegExp('<(?:\\w+:)?' + tag + '>([\\s\\S]*?)</(?:\\w+:)?' + tag + '>')); if (!m) return null;
        const g = k => +((m[1].match(new RegExp('<(?:\\w+:)?' + k + '>(-?\\d+)</(?:\\w+:)?' + k + '>')) || [])[1] || 0);
        return { col: g('col'), row: g('row'), rowOff: g('rowOff') };
      };
      const f = pos('from'), t = pos('to'); if (!f) continue;
      const y0 = rowTop(f.row) + f.rowOff;
      const y1 = t ? rowTop(t.row) + t.rowOff : y0 + +((a.match(/<(?:\w+:)?ext\b[^>]*\bcy="(\d+)"/) || [])[1] || 0);
      const mid = (y0 + y1) / 2;
      let row = f.row;
      while (row < f.row + 500 && rowTop(row + 1) <= mid) row++;
      out.push({ row: row + 1, col: f.col, bytes: files[mp], ext: extOf(mp), how: 'over' });
    }
  }
  /* 2. placed in the cell: vm → valueMetadata → XLRICHVALUE block → rich value → its picture. */
  const meta = T('xl/metadata.xml');
  if (meta && files['xl/richData/rdrichvalue.xml']) {
    const fut = (meta.match(/<futureMetadata\b[^>]*name="XLRICHVALUE"[^>]*>([\s\S]*?)<\/futureMetadata>/) || [])[1] || '';
    const rvb = [...fut.matchAll(/<bk>([\s\S]*?)<\/bk>/g)].map(b => +((b[1].match(/rvb\b[^>]*\bi="(\d+)"/) || [])[1]));
    const vmd = (meta.match(/<valueMetadata\b[^>]*>([\s\S]*?)<\/valueMetadata>/) || [])[1] || '';
    const vmBk = [...vmd.matchAll(/<bk>([\s\S]*?)<\/bk>/g)].map(b => +((b[1].match(/<rc\b[^>]*\bv="(\d+)"/) || [])[1]));
    const st = [...T('xl/richData/rdrichvaluestructure.xml').matchAll(/<s\b[^>]*>([\s\S]*?)<\/s>/g)]
      .map(s => [...s[1].matchAll(/<k\b[^>]*\bn="([^"]+)"/g)].map(k => k[1]));
    const rvs = [...T('xl/richData/rdrichvalue.xml').matchAll(/<rv\b([^>]*)>([\s\S]*?)<\/rv>/g)]
      .map(r => ({ s: +((r[1].match(/\bs="(\d+)"/) || [])[1] || 0), v: [...r[2].matchAll(/<v\b[^>]*>([\s\S]*?)<\/v>/g)].map(v => v[1]) }));
    const relIds = [...T('xl/richData/richValueRel.xml').matchAll(/<rel\b[^>]*r:id="([^"]+)"/g)].map(m => m[1]);
    const rvRels = rels('xl/richData/richValueRel.xml');
    const picOf = vm => {
      const fi = vmBk[vm - 1]; if (!(fi >= 0)) return null;
      const rv = rvs[rvb[fi]]; if (!rv) return null;
      let ki = (st[rv.s] || []).indexOf('_rvRel:LocalImageIdentifier'); if (ki < 0) ki = 0;
      const rel = relIds[+rv.v[ki]], p = rel && rvRels[rel];
      return p && files[p] ? p : null;
    };
    for (const cm of sx.matchAll(/<c\b([^>]*)>/g)) {
      const vm = +((cm[1].match(/\bvm="(\d+)"/) || [])[1] || 0); if (!vm) continue;
      const ref = cm[1].match(/\br="([A-Z]+)(\d+)"/); if (!ref) continue;
      const p = picOf(vm); if (!p) continue;
      out.push({ row: +ref[2], col: pkColIx(ref[1]), bytes: files[p], ext: extOf(p), how: 'cell' });
    }
  }
  return out;
}
async function pkReadFile(file) {
  if (/\.xlsx$/i.test(file.name)) return pkReadXlsx(new Uint8Array(await file.arrayBuffer()));
  return parseCsv(await file.text());
}

/* ---------- matching the columns ----------
 *
 * BY NAME, with the names people actually use, and the header row is FOUND rather than assumed to be
 * row 1 \u2014 a workbook usually opens with a title, a logo row or a totals strip.
 *
 * This is the whole failure mode of the feature: a column that does not match produces no error, it
 * produces a packing list with a figure missing. So nothing is silent here. The preview names every
 * column it matched, every one it could not, and every row it had to drop.
 */
const PK_COLS = [
  ['box',   false, ['box', 'box no', 'box number', 'box #', 'carton', 'carton no', 'ctn', 'ctn no', 'case', 'case no']],
  ['sku',   true,  ['sku', 'msku', 'seller sku', 'item code', 'style', 'item', 'code', 'article code']],
  ['qty',   true,  ['qty', 'quantity', 'units', 'pcs', 'pieces', 'no of pieces', 'qty per box']],
  ['desc',  false, ['description', 'description of goods', 'product', 'title', 'name', 'article', 'item description']],
  ['size',  false, ['size', 'dimension', 'item size']],
  ['mat',   false, ['material', 'composition', 'fabric']],
  ['wt',    false, ['per pcs wt', 'per pc wt', 'unit weight', 'weight per piece', 'pcs wt', 'net wt per pc']],
  // The LINE's total net weight. Most packing sheets carry this rather than a per-piece figure — it
  // is what a scale gives you — so it is read, and the per-piece weight is worked back out of it.
  ['net',   false, ['net wt', 'net weight', 'item net weight', 'item net wt', 'line net', 'net', 'net kg', 'net wt (kg)']],
  ['L',     false, ['l', 'length', 'box length', 'l (cm)', 'length cm']],
  ['W',     false, ['w', 'width', 'box width', 'w (cm)', 'width cm']],
  ['H',     false, ['h', 'height', 'box height', 'h (cm)', 'height cm']],
  ['gross', false, ['gross wt', 'gross weight', 'gross', 'gw', 'gross wt (kg)']],
];
const pkNorm = s => String(s == null ? '' : s).trim().toLowerCase().replace(/[._]/g, ' ')
  .replace(/\s+/g, ' ').replace(/\((kg|cm|kgs|cms)\)$/, '').trim();

function pkMatch(rows) {
  const scan = Math.min(rows.length, 12);
  let best = null;
  for (let r = 0; r < scan; r++) {
    const head = (rows[r] || []).map(pkNorm);
    const idx = {}, seen = {};
    PK_COLS.forEach(([key, , names]) => {
      for (const n of names) {
        const at = head.indexOf(n);
        if (at >= 0 && !seen[at]) { idx[key] = at; seen[at] = 1; return; }
      }
    });
    const need = PK_COLS.filter(([k, req]) => req && idx[k] == null).map(([k]) => k);
    const score = Object.keys(idx).length - need.length * 5;
    if (!best || score > best.score) best = { row: r, idx, need, score, head: rows[r] || [] };
  }
  return best || { row: 0, idx: {}, need: ['box', 'sku', 'qty'], head: [] };
}

/** What is impossible about one row of a packing file, or ''. A blank box number used to join box 1 without a word. */
function pkRowWrong(qty, boxNo, below) {
  if (qty < 0) return `quantity ${qty} is below 0`;
  if (!Number.isInteger(qty)) return `quantity ${qty} is not whole pieces`;
  if (!boxNo) return 'no box number';
  return below.length ? `${below.join(', ')} below 0` : '';
}

/* File rows into BOXES. The file is one row per (box, sku) \u2014 the shape every packing sheet already
 * has \u2014 so the grouping is the box number and nothing else needs a rule.
 *
 * Box DIMENSIONS and a typed GROSS belong to the box, not the line, so they are taken from the FIRST
 * row of each box that carries one. Repeating them on every row of a box is how most people fill
 * these in, and disagreeing rows would otherwise silently take whichever came last. */
function pkBuild(rows, m, defaults) {
  const get = (row, key) => (m.idx[key] == null ? '' : String(row[m.idx[key]] == null ? '' : row[m.idx[key]]).trim());
  const boxes = [], byNo = new Map();
  let dropped = 0, unknown = new Set();
  const wrong = [];   // rows that cannot be packed as written: the file is not saved until they are corrected (28 Nov)
  // Weights the FILE supplied, kept apart from those that came out of the master. Only these are
  // worth writing back — storing the master's own values again would be a no-op that still counts
  // as an edit.
  const fileWt = {};
  for (let r = m.row + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const sku = get(row, 'sku').toUpperCase();
    const qty = pkNum(get(row, 'qty'));
    const boxNo = get(row, 'box');
    // A row with no SKU or nothing in it is a spacer, a subtotal or a stray note. Counted, not kept.
    if (!sku || !qty) { if (row.some(c => String(c || '').trim())) dropped++; continue; }
    const why = pkRowWrong(qty, boxNo, ['L', 'W', 'H', 'gross', 'wt', 'net'].filter(k => pkNum(get(row, k)) < 0));
    if (why) wrong.push({ row: r + 1, sku, why });
    const key = boxNo || '1';   // a blank is listed above and the file refused; this only keeps the preview drawable
    if (!byNo.has(key)) {
      byNo.set(key, { n: byNo.size + 1, label: key, items: [],
        L: defaults.L, W: defaults.W, H: defaults.H });
      boxes.push(byNo.get(key));
    }
    const b = byNo.get(key);
    const L = pkNum(get(row, 'L')), W = pkNum(get(row, 'W')), H = pkNum(get(row, 'H'));
    if (L) b.L = L; if (W) b.W = W; if (H) b.H = H;
    const g = pkNum(get(row, 'gross')); if (g && !b.grossWtOverride) b.grossWtOverride = g;
    // FILLED IN FROM THE APP'S OWN SNAPSHOT where the file did not say. The description, the size and
    // the material are facts about the product; asking somebody to retype them per box is how a
    // packing list ends up describing the wrong goods.
    const info = pkLookupSku(sku) || {};
    if (!info.known) unknown.add(sku);
    // The FILE wins where it actually said something — somebody who typed a description into their
    // own sheet meant it. Everything left blank comes from this app, which is the ordinary case.
    b.items.push({
      sku,
      desc: get(row, 'desc') || info.desc || sku,
      size: get(row, 'size') || info.size || '',
      material: get(row, 'mat') || info.material || defaults.material,
      qty,
      // Per-piece first, then the line net divided by the quantity, then the master. Whichever the
      // sheet actually carried — and the two are never added, they are the same fact twice.
      perPcsWt: (function () {
        const w = pkNum(get(row, 'wt')) || (qty ? pkNum(get(row, 'net')) / qty : 0);
        if (w) { fileWt[sku] = w; return w; }
        return pkNum(info.perPcsWt);
      })(),
    });
  }
  return { boxes, dropped, unknown: [...unknown], fileWt, wrong };
}

/* ---------- storing ---------- */
const PK_STATUS = { draft: 'Draft', progress: 'In progress', done: 'Completed' };
function pkMsg(t, bad) {
  let el = $('pkMsg');
  /* on the Amazon orders to send tab this page is not on screen: the message goes to that tab's own line instead */
  if (el && el.offsetParent === null && $('fbaoMsg')) el = $('fbaoMsg');
  if (el) { el.textContent = t || ''; el.className = bad ? 'err' : 'muted'; }
}

/* READ INTO A LIST OF ITS OWN, THEN SWAPPED IN (16 Dec): this is started from the FBA lists page, the Scan to pack board and the Packing
 * list tab, and two reads running together both pushed into the one shared list, so every saved list showed twice. */
async function loadPk() {
  const snap = await getDocs(collection(db, 'packlist'));
  const read = [];
  snap.forEach(d => read.push({ id: d.id, ...d.data() }));
  read.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.id).localeCompare(String(a.id)));
  /* an order's boxes opened on this screen are not documents: a re-read must not drop them while the screen still holds them */
  PK = read.concat(PK.filter(p => p.virtual && !read.some(r => r.id === p.id)));
  PK_LOADED = true;
}
async function savePkOne(p) {
  if (p.virtual) return packOrderSave(p);   // an Amazon order's boxes live on its FBA list, not in a packing document (pack-core.js)
  if (typeof packFbaKeepInStep === 'function') await packFbaKeepInStep(p);   // the boxes of an FBA list (pack-core.js)
  p.updatedAt = pkToday() + ' ' + new Date().toTimeString().slice(0, 5);
  p.updatedBy = ME.email || '';
  await setDoc(doc(db, 'packlist', p.id), p);
  if (typeof fsMirror === 'function') fsMirror('put', 'packlist/' + p.id, p);
  const at = PK.findIndex(x => x.id === p.id);
  if (at >= 0) PK[at] = p; else PK.unshift(p);
}

async function ensurePack() {
  await loadPkWt();
  if (PK_LOADED) { renderPack(); return; }
  pkMsg('Loading\u2026');
  try { await loadPk(); pkMsg(''); }
  catch (e) { pkMsg('Could not read the saved packing lists: ' + (e.message || e), true); }
  renderPack();
}

/* ---- SHIP FROM THE PACKING LIST (Umesh, 16 Dec) ----
 * The FBA team fills the boxes, then presses Ship here: the same Ship box and the same check as FBA lists waiting (Amazon shipment id
 * and date), so the stock leaves ONLY when this is shipped. Only a list made from an FBA list can be shipped here; a list imported
 * from a file has no pieces held in the store and is just a document. */
const pkListIdOf = p => (p && p.scan && p.scan.fbaListId) || '';
/** Who may ship (Umesh, 16 Dec): an admin, or the person who made the list — the stock leaves the store on Ship. '' = may. */
function pkShipWhy(l) {
  if (!l) return '';
  if (typeof ME === 'undefined' || !ME) return '';   // no signed-in user to judge by: the page always has one, only a test harness does not
  if (ME.admin || l.by === ME.email) return '';
  return 'Only an admin or the person who made this FBA list (' + String(l.by || '?').split('@')[0] + ') can ship it.';
}
/** Pieces on the list that the boxes do not hold: { left, listed } — the pieces that go back to the store on Ship. */
function pkBoxShort(l, p) {
  const boxed = packBoxTotals(p), listed = Object.values(l.lines || {}).reduce((n, x) => n + (+x.qty || 0), 0);
  const inBoxes = Object.values(boxed).reduce((n, x) => n + (+x || 0), 0);
  return { left: Math.max(0, listed - inBoxes), listed, inBoxes };
}
async function pkShip(id) {
  const p = PK.find(x => x.id === id), listId = pkListIdOf(p);
  if (!p || !listId) return pkMsg('This list was imported from a file — it has no pieces held in the store to ship.', true);
  const l = typeof fblLists === 'function' ? fblLists()[listId] : null;
  if (!l) return pkMsg('That FBA list is no longer waiting — press Refresh on FBA Dispatch.', true);
  const noRight = pkShipWhy(l); if (noRight) return pkMsg(noRight, true);
  try {
    /* ONE SHIP BUTTON (Umesh, 16 Dec: "if no difference remove the ship"): scanned or boxed pieces ship as they are; a list with no
     * boxes and no scans ships whole, as listed — the same road, the box says which. */
    if (!pkTotals(p).boxes) return await fblvShipAllOpen(listId);
    /* BOXES FILLED BY HAND (Umesh, 16 Dec): a list that was not scanned is packed from what its boxes hold when Ship is pressed —
     * exactly those pieces ship (the Ship box shows them), the rest of the list goes back to the store. */
    if (l.status === 'open' && typeof fblPackSave === 'function') {
      /* Said BEFORE anything is saved: the boxes hold fewer pieces than the list, and the rest go back to the store. */
      const sh = pkBoxShort(l, p);
      if (sh.left > 0 && typeof confirm === 'function' && !confirm(`The boxes hold ${nf(sh.inBoxes)} of the ${nf(sh.listed)} pieces on this list.\n\nShip ${nf(sh.inBoxes)} and send the other ${nf(sh.left)} back to the store?`)) return pkMsg('Not shipped — nothing changed.');
      const why = await fblPackSave(listId, p.id, packBoxTotals(p));
      if (why) return pkMsg(why, true);
    }
    await fblvShipOpen(listId);
  }
  catch (e) { pkMsg('Could not open Ship: ' + (e.message || e), true); }
}

/* ---- WHAT EACH ROW IS, AND WHAT IT OFFERS (16 Dec, Ravi: "make it better") ----
 * Every row says in one pill where its list stands and offers the ONE next step as its main button; the rest sit under "⋯".
 *   not scanned → Scan to pack · packing → Continue scan · ready to ship → Ship · imported document → Packing list
 * Nothing is stored for this: the pill is worked out from the packing list and its FBA list each time the page is drawn.
 * An imported document (a sheet loaded with Import: no pieces held in the store) can never be shipped here, so it has its own pill
 * and its own filter, and "To ship" no longer lists it.
 * WHEN SOMETHING GOES WRONG: drawing saves and calls nothing; a list whose FBA list has closed shows the pill "FBA list closed". */
const PK_KINDS = {
  new: ['Not scanned', 'pk-g'], packing: ['Packing', 'pk-a'], ready: ['Packed \u00b7 ready to ship', 'pk-b'], shipping: ['Being shipped now', 'pk-b'],
  shipped: ['Shipped', 'pk-s'], doc: ['Imported document', 'pk-g'], closed: ['FBA list closed', 'pk-g'] };
const PK_TO_SHIP = ['new', 'packing', 'ready', 'shipping', 'closed'];
let PK_CHIP = '';   // the chip pressed under "To ship": new, packing or ready; '' = everything still to ship
const PK_SHIP_TITLE = 'Ship: the pieces scanned or put in boxes go; a list with neither goes whole, as listed. Type the Amazon shipment id and the date. The pieces leave the stock when it is shipped.';

const pkPieces = (l, of) => Object.values((l && l.lines) || {}).reduce((n, x) => n + (+x[of] || 0), 0);
const pkFbaListOf = p => (typeof fblLists === 'function' ? fblLists()[pkListIdOf(p)] : null) || null;

/** new | packing | ready | shipping | shipped | doc | closed — what a saved packing list is right now. */
function pkKindOf(p) {
  if (p.status === 'done') return 'shipped';
  if (!pkListIdOf(p)) return 'doc';
  const l = pkFbaListOf(p);
  if (!l) return 'closed';
  if (l.status === 'shipping') return 'shipping';
  if (l.status === 'packed') return 'ready';
  return pkTotals(p).boxes || pkPieces(l, 'packed') ? 'packing' : 'new';
}

/** The pill; a list being packed also shows how far (pieces in boxes of those on the list). */
function pkStatusHtml(kind, p) {
  const [text, cls] = PK_KINDS[kind], pill = `<span class="pk-pill ${cls}">${text}</span>`;
  const l = kind === 'packing' && p ? pkFbaListOf(p) : null;
  if (!l) return pill;
  const total = pkPieces(l, 'qty'), done = Math.min(total, Math.max(pkTotals(p).qty, pkPieces(l, 'packed')));
  return pill + `<div class="pk-bar"><i style="width:${total ? Math.round(done / total * 100) : 0}%"></i></div>`
    + `<div class="muted" style="font-size:11px">${done.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} pcs in boxes</div>`;
}

const pkBtn = (cls, attr, label, title) => `<button type="button" class="${cls}" ${attr}${title ? ` title="${esc(title)}"` : ''}>${label}</button>`;
/** main: the buttons always showing; menu: the ones under "⋯" (none → no "⋯"). */
function pkActionsHtml({ main, menu }) {
  const more = menu.length ? `<span class="pk-more">${pkBtn('ghost pkMore', 'aria-label="More actions" aria-haspopup="true"', '\u22ef')}<div class="pk-menu hide">${menu.join('')}</div></span>` : '';
  return `<div class="pk-act">${main.join('')}${more}</div>`;
}

/** "Link to Amazon order" (fba-list-link.js): sets, changes or takes off the order of an FBA list (⋯ menu). */
const pkLinkBtn = (lid, l) => pkBtn('ghost pkLink', lid, l && l.orderNo ? 'Change Amazon order' : 'Link to Amazon order', 'Count this list against an Amazon order: shipping it then books to that order first');
/** The buttons of a saved row, by what the row is. */
function pkSavedActions(p, kind) {
  const id = `data-id="${esc(p.id)}"`, lid = `data-lid="${esc(pkListIdOf(p))}"`;
  const scan = label => pkBtn('pkScan pk-scanbtn', lid, label, "Scan this FBA list's pieces");
  const ship = isMain => pkBtn(isMain ? 'pkShip pk-shipbtn' : 'ghost pkShip', id, 'Ship', PK_SHIP_TITLE);
  const open = pkBtn('ghost pkOpen', id, pkListIdOf(p) ? 'Fill boxes' : 'Open');
  const print = pkBtn('ghost pkPrint', id, 'Packing list'), labels = pkBtn('ghost pkLbl', id, 'Labels');
  const amz = pkBtn('ghost pkAmz', id, 'FBA file', "Fill Amazon's box-content template from this list — pick the .xlsx Amazon gave you and it comes back with the quantities, weights and sizes in it");
  const del = pkBtn('ghost pkDel pk-del', id, 'Delete');
  const plan = {
    new: { main: [scan('Scan to pack'), ship(false)], menu: [open, print, labels, amz, del] },
    packing: { main: [scan('Continue scan')], menu: [open, ship(false), print, labels, amz, del] },
    ready: { main: [ship(true)], menu: [open, print, labels, amz, del] },
    doc: { main: [print], menu: [open, labels, amz, del] },
  };
  const out = plan[kind] || { main: [], menu: [open, print, labels, amz, del] }, l = pkFbaListOf(p);
  if (pkListIdOf(p) && typeof fllMayLink === 'function' && fllMayLink(l)) out.menu = [pkLinkBtn(lid, l)].concat(out.menu);
  return out;
}

/** The buttons of an FBA list nobody has scanned or boxed yet. */
function pkWaitingActions(id, l) {
  const lid = `data-lid="${esc(id)}"`, kind = pkWaitKind(l);
  const cancel = (typeof fblvMayCancel === 'function' && fblvMayCancel(l) ? [pkBtn('ghost pkCancelList', lid, 'Cancel list')] : []);
  if (typeof fllMayLink === 'function' && fllMayLink(l)) cancel.unshift(pkLinkBtn(lid, l));
  /* A list made for an Amazon order keeps its boxes on the list itself, so its Ship reads them back (pkShipOrd, as on the order's row);
   * a list with no order ships as listed (pkShipAll), as before. */
  const ship = l && l.orderNo ? pkBtn('ghost pkShipOrd', lid, 'Ship', PK_SHIP_TITLE)
    : pkBtn('ghost pkShipAll', lid, 'Ship', 'Ship every piece on the list as listed, with no scan and no boxes. Type the Amazon shipment id and the date.');
  return { main: [pkBtn('pkScan pk-scanbtn', lid, kind === 'new' ? 'Scan to pack' : 'Continue scan'),
    pkBtn('ghost pkBoxes', lid, 'Fill boxes', 'Type the boxes by hand: pieces in each box, size and weight'), ship], menu: cancel };
}

/** Where a waiting FBA list stands: ready (packed), packing (boxes typed or pieces scanned) or new (nothing yet). */
function pkWaitKind(l) {
  if (l && l.status === 'packed') return 'ready';
  return l && ((l.box && (l.box.boxes || []).length) || pkPieces(l, 'packed') > 0) ? 'packing' : 'new';
}
/** The Amazon order a packing list belongs to: the order its FBA list was made for (a document with no FBA list may carry one itself). */
function pkOrderOf(p) {
  const l = pkFbaListOf(p);
  return String((l && l.orderNo) || (p && p.orderNo) || '').trim();
}
/** The order as a button: it opens that order and its SKUs on the "Amazon orders to send" tab. */
const pkOrderChip = no => no ? `<button type="button" class="pk-chip pkGoOrder" data-ord="${esc(no)}" title="Open this Amazon order and its SKUs">${esc(no)}</button>` : '<span class="muted">—</span>';
/** A waiting list's boxes (kept on the list) in the shape pkTotals / pkStatusHtml read. */
const pkWaitDoc = (id, l) => ({ id: packFbaIdOf(id), scan: { fbaListId: id }, boxes: (l.box && l.box.boxes) || [], pkgWt: l.box && l.box.pkgWt, volDiv: l.box && l.box.volDiv });
/** Open an order from its packing list: the Amazon orders to send tab, with the SKUs of that order. */
function pkGoOrder(no) {
  if (typeof FBAO === 'undefined' || typeof fbaoRender !== 'function') return;
  FBAO.tab = 'orders'; FBAO.mode = '';
  fbaoRender();
  if (typeof SOX !== 'undefined' && !SOX.rows && typeof fbaoLoad === 'function') return fbaoLoad(false);
  if (typeof fbaoSkusOpen === 'function') fbaoSkusOpen(no);
}
/** And back: the packing list(s) of an order — the FBA lists waiting tab, searched for that order. */
function pkGoLists(no) {
  if (typeof FBAO === 'undefined' || typeof fbaoRender !== 'function') return;
  FBAO.tab = 'lists';
  fbaoRender();
  const s = $('pkSearch'); if (s) s.value = no;
  const st = $('pkStatus'); if (st) st.value = 'open';
  PK_CHIP = '';
  renderPack();
}

/* ---- FBA LISTS NOT YET SCANNED, AS ROWS OF THIS PAGE (Umesh, 16 Dec: one page for FBA lists and the packing list, no double entry) ----
 * A waiting FBA list that has no packing list yet is drawn here as a row, so every FBA list is on this page from the moment it is
 * made: Scan to pack starts its packing list, Fill boxes opens its boxes, Ship sends it as listed, Cancel list frees its pieces. */
function pkWaitingAll() {
  if (typeof fblOn !== 'function' || !fblOn() || typeof fblvWaiting !== 'function') return [];
  const have = new Set(PK.map(p => p.id));
  return fblvWaiting().filter(([id]) => !have.has(packFbaIdOf(id)));
}
function pkWaitingLists() {
  const q = ($('pkSearch').value || '').trim().toLowerCase(), acc = $('pkAccount').value, st = $('pkStatus').value;
  if (st === 'done' || st === 'doc') return [];
  return pkWaitingAll().filter(([id, l]) => {
    const day = String(l.at || '').slice(0, 10);
    if (st === 'open' && PK_CHIP && pkWaitKind(l) !== PK_CHIP) return false;
    if (acc && l.account !== acc) return false;
    if ($('pkFrom').value && day < $('pkFrom').value) return false;
    if ($('pkTo').value && day && day > $('pkTo').value) return false;
    return !q || (fblvTitle(l) + ' ' + l.account + ' ' + id + ' ' + (l.orderNo || '')).toLowerCase().includes(q);
  });
}
/** The account as a coloured chip, so a Ridhi list and a CPC list are told apart at a glance (Umesh, 16 Dec). */
function pkAccChip(account) {
  const a = String(account || '').trim(); if (!a) return '';
  return `<span class="pk-chip ${/cpc/i.test(a) ? 'pk-chip-cpc' : 'pk-chip-ridhi'}">${esc(a)}</span>`;
}
function pkWaitingRow(id, l) {
  const qty = pkPieces(l, 'qty'), actions = pkActionsHtml(pkWaitingActions(id, l)), by = esc((l.by || '').split('@')[0]);
  const day = String(l.at || '').slice(0, 10).split('-').reverse().join('-');
  /* the boxes typed for this list (kept on the list) and how far it is packed, so a list being packed does not read "0 boxes" */
  const kind = pkWaitKind(l), doc = pkWaitDoc(id, l), t = pkTotals(doc), pill = pkStatusHtml(kind === 'ready' ? 'ready' : kind, doc);
  const order = String(l.orderNo || '').trim(), inv = esc((l.box && l.box.invoice) || '');
  if (typeof mobOn === 'function' && mobOn()) return `<tr class="pk-waiting"><td class="pk-mc"><div class="pk-mc-top"><b>${esc(fblvTitle(l))}</b>${pill}</div>`
    + `<div class="pk-mc-figs"><span><b>${t.boxes}</b> boxes</span><span><b>${qty.toLocaleString('en-US')}</b> pcs</span><span>${pkAccChip(l.account)}</span><span class="muted">${esc(day)}</span></div>`
    + (order ? `<div class="pk-mc-figs"><span>${pkOrderChip(order)}</span></div>` : '') + `<div class="pk-mc-acts">${actions}</div></td></tr>`;
  return `<tr class="pk-waiting"><td>${esc(day)}</td><td class="muted">${inv || '—'}</td>`
    + `<td><b>${esc(fblvTitle(l))}</b><div class="muted" style="font-size:11px">made by ${by}</div></td><td>${pkOrderChip(order)}</td><td>${pill}</td>`
    + `<td>${pkAccChip(l.account)}</td><td class="num">${t.boxes}</td><td class="num">${qty.toLocaleString('en-US')}</td><td class="num${t.boxes ? '' : ' muted'}">${t.boxes ? t.net.toFixed(2) : '—'}</td>`
    + `<td>${actions}</td></tr>`;
}
/** The "Scan to pack" button on the right of the toolbar: the Pack & verify board on FBA lists when they are on, else the old scan. */
async function pkScanPress() {
  try {
    if (typeof packFbaOn === 'function' && packFbaOn() && typeof pkvOpen === 'function') {
      await pkvOpen();
      const m = $('fgMsg');   // pkvOpen speaks on the Finished Goods line, which is not on this page: say a refusal here
      if (m && m.className === 'err' && m.textContent) pkMsg(m.textContent, true);
    } else await pksOpen();
  } catch (e) { pkMsg('Scan to pack could not start: ' + (e.message || e), true); }
}

/** Is a row of this kind in the view the "To ship / Imported documents / Shipped / All" box (and the chip) ask for? */
function pkInView(kind, view) {
  if (view === 'doc') return kind === 'doc';
  if (view === 'done') return kind === 'shipped';
  if (view === 'open') return PK_TO_SHIP.includes(kind) && (!PK_CHIP || kind === PK_CHIP);
  return true;
}

function pkFiltered() {
  const q = ($('pkSearch').value || '').trim().toLowerCase();
  const acc = $('pkAccount').value, from = $('pkFrom').value, to = $('pkTo').value;
  const view = $('pkStatus').value;
  return PK.filter(p => {
    if (!pkInView(pkKindOf(p), view)) return false;
    if (acc && (p.account || '') !== acc) return false;
    if (from && String(p.date || '') < from) return false;
    if (to && String(p.date || '') > to) return false;
    if (q && !((p.title || '') + ' ' + (p.invoice || '') + ' ' + (p.account || '') + ' ' + pkOrderOf(p)).toLowerCase().includes(q)) return false;
    return true;
  });
}

/* ---- the chips under the filters: how many lists stand where, and a press shows just those ---- */
function pkCounts() {
  const c = { new: 0, packing: 0, ready: 0, shipping: 0, closed: 0, doc: 0 };
  pkWaitingAll().forEach(([, l]) => { c[pkWaitKind(l)]++; });   // a waiting list with boxes typed or pieces scanned is "packing", not "not scanned"
  PK.forEach(p => { const kind = pkKindOf(p); if (kind in c) c[kind]++; });
  c.active = PK_TO_SHIP.reduce((n, kind) => n + c[kind], 0);
  return c;
}
function pkChipsHtml() {
  /* the two views of this page, when the Amazon sales-order code is on the page: by packing list, or by Amazon order + SKUs */
  const seg = typeof fbaoOrders === 'function' && pkOrdersViewOn()
    ? '<span class="pk-seg">' + [['lists', 'Packing lists'], ['orders', 'Amazon orders']].map(([k, label]) =>
      `<button type="button" class="pk-chip${PK_VIEW === k ? ' on' : ''}" data-pkview="${k}">${label}</button>`).join('') + '</span> ' : '';
  if (PK_VIEW === 'orders' && typeof fbaoOrders === 'function') {
    const all = typeof SOX !== 'undefined' && SOX.rows && FGI.rows ? fbaoOrders() : [], n = m => all.filter(x => x.mode === m).length;
    const mc = (m, label) => `<button type="button" class="pk-chip${(FBAO.mode || '') === m ? ' on' : ''}" data-pkmode="${m}">${label}</button>`;
    return seg + mc('', 'AIR + SEA') + mc('AIR', `AIR · ${n('AIR')}`) + mc('SEA', `SEA · ${n('SEA')}`);
  }
  return seg + pkChipsHtmlLists();
}
function pkChipsHtmlLists() {
  const c = pkCounts(), view = $('pkStatus').value;
  const pressed = view === 'doc' ? 'doc' : view === 'open' ? (PK_CHIP || 'active') : '';
  const chip = (key, label) => `<button type="button" class="pk-chip${pressed === key ? ' on' : ''}" data-chip="${key}"><b>${c[key].toLocaleString('en-US')}</b> ${label}</button>`;
  return chip('active', 'to ship') + chip('new', 'not scanned') + chip('packing', 'packing') + chip('ready', 'ready to ship') + chip('doc', 'imported documents');
}
if ($('pkChips')) $('pkChips').onclick = e => {
  const v = e.target.closest('[data-pkview]');
  if (v && v.dataset && v.dataset.pkview) { PK_VIEW = v.dataset.pkview === 'orders' ? 'orders' : 'lists'; return renderPack(); }
  const m = e.target.closest('[data-pkmode]');
  if (m && m.dataset && m.dataset.pkmode !== undefined) { FBAO.mode = m.dataset.pkmode; return renderPack(); }
  const b = e.target.closest('[data-chip]'); if (!b) return;
  const key = b.dataset.chip;
  $('pkStatus').value = key === 'doc' ? 'doc' : 'open';
  PK_CHIP = key === 'active' || key === 'doc' ? '' : key;
  renderPack();
};

/* ---- the "⋯" menu: one open at a time, placed on the screen (fixed) so the table's own scrolling cannot cut it off ---- */
const pkCloseMenus = () => document.querySelectorAll('.pk-menu').forEach(m => m.classList.add('hide'));
function pkToggleMenu(button) {
  const menu = button.nextElementSibling, wasOpen = !menu.classList.contains('hide');
  pkCloseMenus();
  if (wasOpen) return;
  menu.classList.remove('hide');
  const r = button.getBoundingClientRect(), fitsBelow = window.innerHeight - r.bottom > menu.offsetHeight + 8;
  menu.style.right = Math.round(window.innerWidth - r.right) + 'px';
  menu.style.top = Math.max(4, Math.round(fitsBelow ? r.bottom + 4 : r.top - menu.offsetHeight - 4)) + 'px';
}
if (typeof document.addEventListener === 'function') {
  document.addEventListener('click', pkCloseMenus);
  window.addEventListener('scroll', pkCloseMenus, true);
}

/** A cell that is edited where it is read and saved as it is typed. */
const pkBox = (p, f, v, w, ph) => `<input class="pkCell" data-id="${esc(p.id)}" data-f="${f}" value="${esc(v || '')}" placeholder="${ph || '\u2014'}" style="width:${w};padding:3px 6px;font-size:12px">`;

/** One saved packing list: a table row, or on a phone a card (core/mobile.js, 2026-10-16) with the same boxes and buttons. */
function pkSavedRow(p) {
  const t = pkTotals(p), kind = pkKindOf(p), actions = pkActionsHtml(pkSavedActions(p, kind)), by = esc((p.by || '').split('@')[0]);
  if (typeof mobOn === 'function' && mobOn()) return `<tr><td class="pk-mc">
      <div class="pk-mc-top">${pkBox(p, 'title', p.title, '100%', '(untitled)')}${pkStatusHtml(kind, p)}</div>
      <div class="pk-mc-figs"><span><b>${t.boxes}</b> boxes</span><span><b>${t.qty.toLocaleString('en-US')}</b> pcs</span>
        <span><b>${t.net.toFixed(2)}</b> kg net</span><span class="muted">${by}</span></div>
      ${pkOrderOf(p) ? `<div class="pk-mc-figs"><span>${pkOrderChip(pkOrderOf(p))}</span></div>` : ''}
      <div class="pk-mc-row">
        <label>Date<input class="pkCell" data-id="${esc(p.id)}" data-f="date" type="date" value="${esc(p.date || '')}"></label>
        <label>Invoice #${pkBox(p, 'invoice', p.invoice, '100%')}</label>
        <label class="pk-mc-wide">FBA account ${pkAccChip(p.account)}${pkBox(p, 'account', p.account, '100%')}</label>
      </div>
      <div class="pk-mc-acts">${actions}</div></td></tr>`;
  return `<tr>
      <td style="padding:2px 4px"><input class="pkCell" data-id="${esc(p.id)}" data-f="date" type="date"
        value="${esc(p.date || '')}" style="width:130px;padding:3px 6px;font-size:12px"></td>
      <td style="padding:2px 4px">${pkBox(p, 'invoice', p.invoice, '108px')}</td>
      <td style="padding:2px 4px">${pkBox(p, 'title', p.title, '210px', '(untitled)')}
        <div class="muted" style="font-size:11px">${esc(p.updatedBy || p.by || '')}</div></td>
      <td>${pkOrderChip(pkOrderOf(p))}</td>
      <td>${pkStatusHtml(kind, p)}</td>
      <td style="padding:2px 4px">${pkAccChip(p.account)}${pkBox(p, 'account', p.account, '150px')}</td>
      <td class="num">${t.boxes}</td>
      <td class="num">${t.qty.toLocaleString('en-US')}</td>
      <td class="num">${t.net.toFixed(2)}</td>
      <td>${actions}</td></tr>`;
}

/** The buttons of the table, wired. The same for the packing-list rows and for the rows of the Amazon-orders view. */
/* What the buttons of an FBA list do, as functions: the packing page wires them to its rows (pkWireTable) and the Amazon orders to
 * send tab calls them from the rows of its orders (pkOrderPress), so one road is walked wherever the button is. */
const pkDoScan = lid => pkvOpenFbaList(lid).catch(e => pkMsg('Scan to pack could not start: ' + (e.message || e), true));
function pkDoShipAll(lid) {
  const l = typeof fblLists === 'function' ? fblLists()[lid] : null, noRight = pkShipWhy(l);
  if (noRight) return pkMsg(noRight, true);
  return fblvShipAllOpen(lid);
}
/** Ship on an Amazon order's row: its boxes are read back from the FBA list, then the same Ship as everywhere. */
async function pkDoShipOrd(lid) {
  try {
    const l = typeof fblLists === 'function' ? fblLists()[lid] : null, noRight = pkShipWhy(l);
    if (noRight) return pkMsg(noRight, true);
    const got = await packFbaSession(lid, {});
    if (got.err) return pkMsg(got.err, true);
    await pkShip(got.p.id);
  } catch (e) { pkMsg('Could not open Ship: ' + (e.message || e), true); }
}
/** Fill boxes on a list with no packing list yet: make it (as Scan to pack does), then open the box editor on it. */
async function pkDoBoxes(lid) {
  try {
    if (typeof loadPkWt === 'function') await loadPkWt();   // the per-piece weights the editor fills in
    const got = await packFbaSession(lid, {});
    if (got.err) return pkMsg(got.err, true);
    renderPack();
    pkOpen(got.p.id);
  } catch (e) { pkMsg('Could not open the boxes: ' + (e.message || e), true); }
}
/** A press on a button of an order's row in the Amazon orders to send tab. true = it was one of ours and has been answered. */
function pkOrderPress(btn, e) {
  const has = c => btn.classList && btn.classList.contains(c), lid = btn.dataset && btn.dataset.lid;
  if (has('pkMore')) { if (e) e.stopPropagation(); pkToggleMenu(btn); return true; }
  if (has('pkScan')) { pkDoScan(lid); return true; }
  if (has('pkBoxes')) { pkDoBoxes(lid); return true; }
  if (has('pkShipOrd')) { pkDoShipOrd(lid); return true; }
  if (has('pkCancelList')) { FBLV_ACTIONS.cancel(lid); return true; }
  if (has('pkOrdMake')) { pkDoOrdMake(btn.dataset.ord); return true; }
  if (has('pkOrdGo')) { pkGoLists(btn.dataset.ord); return true; }
  return false;
}
function pkWireTable() {
  $('pkTable').querySelectorAll('.pkMore').forEach(b => b.onclick = e => { e.stopPropagation(); pkToggleMenu(b); });
  $('pkTable').querySelectorAll('.pkOpen').forEach(b => b.onclick = () => pkOpen(b.dataset.id));
  $('pkTable').querySelectorAll('.pkShip').forEach(b => b.onclick = () => pkShip(b.dataset.id));
  $('pkTable').querySelectorAll('.pkScan').forEach(b => b.onclick = () => pkDoScan(b.dataset.lid));
  $('pkTable').querySelectorAll('.pkShipAll').forEach(b => b.onclick = () => pkDoShipAll(b.dataset.lid));
  $('pkTable').querySelectorAll('.pkShipOrd').forEach(b => b.onclick = () => pkDoShipOrd(b.dataset.lid));
  $('pkTable').querySelectorAll('.pkBoxes').forEach(b => b.onclick = () => pkDoBoxes(b.dataset.lid));
  $('pkTable').querySelectorAll('.pkLink').forEach(b => b.onclick = () => fllLinkOpen(b.dataset.lid));
  $('pkTable').querySelectorAll('.pkGoOrder').forEach(b => b.onclick = () => pkGoOrder(b.dataset.ord));
  $('pkTable').querySelectorAll('.pkCancelList').forEach(b => b.onclick = () => FBLV_ACTIONS.cancel(b.dataset.lid));
  $('pkTable').querySelectorAll('.pkPrint').forEach(b => b.onclick = () => pkPrintList(PK.find(x => x.id === b.dataset.id)));
  $('pkTable').querySelectorAll('.pkLbl').forEach(b => b.onclick = () => pkLabelsAsk(PK.find(x => x.id === b.dataset.id)));
  $('pkTable').querySelectorAll('.pkAmz').forEach(b => b.onclick = () => pkAmzAsk(b.dataset.id));
  $('pkTable').querySelectorAll('.pkDel').forEach(b => b.onclick = () => pkDelete(b.dataset.id));
}

/* ---- THE AMAZON-ORDERS VIEW (Umesh, 16 Dec: "do that with the Amazon order, not packing list — Amazon orders + SKUs") ----
 * The same page, seen by sales order instead of by packing list: one row per approved Amazon order with pieces still to send
 * (figures from fba-amazon-orders.js, nothing new counted), a ▸ that opens its SKUs under it, and on the row the buttons of the
 * order's FBA list — Scan to pack, Fill boxes, Ship — or Make FBA list while the order has none. Nothing is stored here. */
let PK_VIEW = 'lists';           // 'lists' | 'orders'
/** THE PACKING LISTS ARE BACK AS THE PAGE UNDER "FBA LISTS WAITING" (Umesh, 17 Dec: "make it like the old packing list ... connect the Amazon
 *  orders to their packing list"). The Amazon orders have their own tab ("Amazon orders to send"), so the orders view INSIDE this page and
 *  its switch stay hidden. The code stays: set window.PK_ORDERS_VIEW = true to draw the switch (Packing lists | Amazon orders) again. */
const pkOrdersViewOn = () => typeof window !== 'undefined' && window.PK_ORDERS_VIEW === true;
const PK_ORD_OPEN = new Set();   // the orders whose SKUs are open

/** The FBA lists made for this order that are still waiting: [[id, list]]. */
function pkOrdLists(no) {
  if (typeof fblvWaiting !== 'function') return [];
  return fblvWaiting().filter(([, l]) => obUC(l && l.orderNo) === no);
}
function pkOrdActions(x, may) {
  const mine = pkOrdLists(x.no), main = [], menu = [];
  let onList = 0;
  mine.forEach(([, l]) => { onList += pkPieces(l, 'qty'); });
  if (mine.length) {
    const [id, l] = mine[0], lid = `data-lid="${esc(id)}"`, boxed = !!(l.box && (l.box.boxes || []).length) || pkPieces(l, 'packed') > 0;
    /* Ship rebuilds the boxes from the list itself (packFbaSession), so it is right after a reload too: boxed pieces ship as boxed,
     * a list with no boxes ships whole as listed. */
    main.push(pkBtn('pkScan pk-scanbtn', lid, boxed ? 'Continue scan' : 'Scan to pack', "Scan this order's FBA list pieces"),
      pkBtn('ghost pkBoxes', lid, 'Fill boxes', 'Type the boxes by hand: pieces in each box, size and weight'),
      pkBtn('ghost pkShipOrd', lid, 'Ship', PK_SHIP_TITLE));
    menu.push(pkBtn('ghost pkOrdGo', `data-ord="${esc(x.no)}"`, 'Open packing list', "Open this order's packing list on the FBA lists waiting tab"));
    if (typeof fblvMayCancel === 'function' && fblvMayCancel(l)) menu.push(pkBtn('ghost pkCancelList', lid, 'Cancel list'));
  }
  if (may && x.pending > onList) main.push(pkBtn('ghost pkOrdMake', `data-ord="${esc(x.no)}"`, mine.length ? 'Make another list' : 'Make FBA list'));
  /* the order and its packing list(s), said on the row: how many lists, how many boxes are typed on them */
  const boxes = mine.reduce((n, [, l]) => n + ((l.box && l.box.boxes) || []).length, 0);
  const said = mine.length ? `<div class="muted" style="font-size:11px">${mine.length} packing list${mine.length > 1 ? 's' : ''} · ${boxes} box${boxes === 1 ? '' : 'es'}</div>` : '';
  return { html: pkActionsHtml({ main, menu }) + said, lists: mine.length };
}
function pkOrdSkusHtml(x) {
  const rows = x.skus.map(s => `<tr><th scope="row">${esc(s.sku)}</th><td class="num">${nf(s.ordered)}</td><td class="num">${nf(s.ready)}</td>`
    + `<td class="num">${nf(s.sent)}</td><td class="num"><b class="fbao-pend">${nf(s.pending)}</b></td><td>${fbaoStatusCell(x.no, s)}</td></tr>`).join('');
  return '<table class="xl fbao-t"><thead><tr><th scope="col">SKU</th><th scope="col" class="num">Ordered</th><th scope="col" class="num">Ready in store</th>'
    + `<th scope="col" class="num">Sent to FBA</th><th scope="col" class="num">Pending</th><th scope="col">Status · shipment</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function pkOrdRow(x, may) {
  const open = PK_ORD_OPEN.has(x.no), act = pkOrdActions(x, may);
  const pill = FBAO_MODE_PILL[x.mode] ? `<span class="pill ${FBAO_MODE_PILL[x.mode]}">${esc(x.mode)}</span>` : '<span class="muted">—</span>';
  return `<tr class="pk-ord"><td>${pkBtn('ghost pkOrdTog', `data-ord="${esc(x.no)}" aria-expanded="${open}"`, open ? '▾' : '▸', 'Show or hide the SKUs of this order')}</td>`
    + `<td>${pill}</td><th scope="row">${esc(x.no)}<div class="muted" style="font-size:11px">${nf(x.skus.length)} SKU(s)</div></th><td>${esc(x.month || '—')}</td><td>${esc(x.by || '—')}</td>`
    + `<td class="num"><b>${nf(x.ordered)}</b></td><td class="num">${nf(x.ready)}</td><td class="num">${nf(x.sent)}</td>`
    + `<td class="num">${fbaoPendingCell(x)}</td><td>${fbaoCompleteCell(x)}</td><td>${act.html}</td></tr>`
    + (open ? `<tr class="pk-ord-skus"><td></td><td colspan="10">${pkOrdSkusHtml(x)}</td></tr>` : '');
}
function pkOrdersBody() {
  if (FBAO.err) return `<tbody><tr><td colspan="11" class="err" style="padding:14px">The sales orders could not be read: ${esc(FBAO.err)} — press Refresh.</td></tr></tbody>`;
  if (FBAO.busy || !SOX.rows || FGI.busy || !FGI.rows) return '<tbody><tr><td colspan="11" class="muted" style="padding:14px">Reading the Amazon sales orders…</td></tr></tbody>';
  const q = ($('pkSearch').value || '').trim().toLowerCase(), may = typeof fblvMayList === 'function' && fblvMayList();
  const list = fbaoOrders().filter(x => (!FBAO.mode || x.mode === FBAO.mode)
    && (!q || (x.no + ' ' + x.skus.map(s => s.sku).join(' ')).toLowerCase().includes(q)));
  if (!list.length) return '<tbody><tr><td colspan="11" class="muted" style="padding:14px">No approved Amazon order has pieces still to send under these filters.</td></tr></tbody>';
  return '<tbody>' + list.map(x => pkOrdRow(x, may)).join('') + '</tbody>';
}
/** Make FBA list for an order (the box of fba-lists-view.js on the order's lane and what it still needs). */
async function pkDoOrdMake(no) {
  try {
    await fbaoMake(no);
    const m = $('fbaMsg');   // fbaoMake says a refusal on the FBA line, which may not be on screen: say it here too
    if (m && m.className === 'err' && m.textContent) pkMsg(m.textContent, true);
    renderPack();
  } catch (e) { pkMsg('Could not start the FBA list: ' + (e.message || e), true); }
}
function pkRenderOrders() {
  const head = '<thead><tr><th></th><th>Mode</th><th>Sales order</th><th>For month</th><th>Deliver by</th><th class="num">Ordered</th><th class="num">Ready in store</th>'
    + '<th class="num">Sent to FBA</th><th class="num">Pending</th><th>% complete</th><th></th></tr></thead>';
  /* the sales orders are read the first time this view opens (and on Refresh); a failed read is said, not retried in a loop */
  if (!SOX.rows && !FBAO.busy && !FBAO.err) fbaoLoad(false);
  $('pkChips').innerHTML = pkChipsHtml();
  $('pkTable').classList.toggle('pk-cards', false);
  $('pkTable').innerHTML = head + pkOrdersBody();
  pkWireTable();
  $('pkTable').querySelectorAll('.pkOrdTog').forEach(b => b.onclick = () => {
    const no = b.dataset.ord; if (PK_ORD_OPEN.has(no)) PK_ORD_OPEN.delete(no); else PK_ORD_OPEN.add(no);
    renderPack();
  });
  $('pkTable').querySelectorAll('.pkOrdMake').forEach(b => b.onclick = () => pkDoOrdMake(b.dataset.ord));
  pkMsg('Approved Amazon sales orders with pieces still to send · complete = sent to FBA, pending = ordered − sent. Press ▸ to see the SKUs of an order.');
}
/** The filters that belong to packing lists (account, dates, status) are hidden in the orders view. */
function pkFilterBoxes(show) {
  ['pkAccount', 'pkFrom', 'pkTo', 'pkStatus'].forEach(id => { const e = $(id); if (e && e.style) e.style.display = show ? '' : 'none'; });
}

function renderPack() {
  if (!pkOrdersViewOn()) PK_VIEW = 'lists';   // the orders have their own tab: this page is the packing lists
  pkFilterBoxes(PK_VIEW !== 'orders');
  if (PK_VIEW === 'orders' && typeof fbaoOrders === 'function') return pkRenderOrders();
  // The account list is built from what has actually been saved, so it can never offer a filter that
  // matches nothing.
  const accs = [...new Set(PK.map(p => p.account).filter(Boolean))].sort();
  const sel = $('pkAccount'), keep = sel.value;
  sel.innerHTML = '<option value="">All FBA accounts</option>'
    + accs.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
  sel.value = accs.includes(keep) ? keep : '';
  if ($('pkStatus').value !== 'open') PK_CHIP = '';   // a chip only narrows "To ship"

  const rows = pkFiltered();
  const waiting = pkWaitingLists();
  const phone = typeof mobOn === 'function' && mobOn();
  const head = '<thead><tr><th>Date</th><th>Invoice #</th><th>Title</th><th>Amazon order</th><th>Status</th><th>FBA account</th>'
    + '<th class="num">Boxes</th><th class="num">Pieces</th>'
    + '<th class="num">Net wt (kg)</th><th></th></tr></thead>';
  if ($('pkChips')) $('pkChips').innerHTML = pkChipsHtml();
  if ($('pkTable').classList) $('pkTable').classList.toggle('pk-cards', phone);
  if (!rows.length && !waiting.length) {
    $('pkTable').innerHTML = (phone ? '' : head) + `<tbody><tr><td colspan="10" class="muted" style="padding:14px">`
      + (PK.length ? 'No packing list matches these filters.'
        : 'Nothing saved yet \u2014 press \u201cImport\u201d and pick your packing sheet (.xlsx or .csv).')
      + '</td></tr></tbody>';
    return;
  }
  $('pkTable').innerHTML = (phone ? '' : head) + '<tbody>' + waiting.map(([id, l]) => pkWaitingRow(id, l)).join('') + rows.map(pkSavedRow).join('') + '</tbody>';

  /* EDITED WHERE IT IS READ. Opening a whole editor to fix a mistyped title is a lot of doors for a
   * small mistake, and the mistakes that survive are exactly the small ones. Saved as it is typed,
   * so no half-changed row sits waiting on a button nobody pressed. */
  $('pkTable').querySelectorAll('.pkCell').forEach(el => {
    el.onchange = async () => {
      const p = PK.find(x => x.id === el.dataset.id); if (!p) return;
      const f = el.dataset.f, was = p[f];
      p[f] = (f === 'status') ? el.value : el.value.trim();
      try { await savePkOne(p); renderPack(); pkMsg('Saved.'); }
      catch (e) { p[f] = was; renderPack(); pkMsg('Could not save that: ' + (e.message || e), true); }
    };
  });
  pkWireTable();

  const t = rows.reduce((a, p) => { const x = pkTotals(p); a.b += x.boxes; a.q += x.qty; a.n += x.net; return a; }, { b: 0, q: 0, n: 0 });
  pkMsg((waiting.length ? `${waiting.length} FBA list(s) not scanned yet \u00b7 ` : '') + `${rows.length} list(s) of ${PK.length} \u00b7 ${t.b} boxes \u00b7 ${t.q.toLocaleString('en-US')} pcs \u00b7 ${t.n.toFixed(2)} kg net`);
}
