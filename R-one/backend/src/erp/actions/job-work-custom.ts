/* ACTION · JOB WORK, CUSTOM-ORDER ISSUE — a one-off item with no SKU yet (9 Dec, stock phase part 8).
 *
 * Page: Replenish-App/src/app/production/job-work-entry.js (bwSave with the "Custom order" box ticked, ptGenCustomSku, bdCustomMaster).
 * The page mints the code in the browser from ITS copy of the registers, writes the issue, then writes the Custom SKUs record in a second,
 * separate write that can fail. Here, as the signed-in person, in ONE transaction:
 *   - the right: admin or the Job Work screen (pbase); never a vendor; the employee must be on the list for the type
 *   - the item: article / subtype taken in the master's own spelling; colour and size typed. An existing product with exactly these four is
 *     REUSED (master first, then an earlier custom issue, as the page does); only if there is none is a code
 *     minted: <prefix>-CUST-<yymmdd India, the day it is entered>-<nn>, the next free number read from the master, the Custom SKUs list and the registers UNDER A LOCK, so
 *     two people issuing at once cannot get the same code
 *   - the Order ID is typed or ETSY / SHOPIFY / B2B / ONLINE and kept as custOrder (never orderNo); the channel is worked out as on the page
 *   - the same number rule (whole pieces), date window (today to 60 days back), a count above 1,500 asked about (bigOk), and a twin issue within
 *     two minutes asked about (again) as an ordinary issue
 *   - a SKU typed by hand (sku) is taken as it is, known or not, as on the page; the page's own draft id (id) may be sent, so Save pressed
 *     twice is one entry
 *   - the issue and, for a code neither the master nor the list has, its Custom SKUs record are written together; a repeat of the same
 *     request makes one entry
 * LOOKUPS (deps, refused in words when not given): reusing a MASTER SKU needs skuOf (zip / ruffle flags) and printerSku (the page refuses a
 * printer's SKU without an order, and a custom issue has none); a zip or ruffle item needs materials, as in an ordinary issue.
 * Said plainly: the next number reads the master, the Job Work registers (open and completed), cutting and press, as the page does, and also the
 * Custom SKUs list, which the page does not: a number taken there belongs to another item. */

import type { Sql } from '../../lib/pg.ts';
import { requestKey } from './tx-kit.ts';
import { ptNum, obUC } from './job-work-correction.ts';
import { mergeBase } from '../order-alerts.ts';
import { rw, mayUse, reqErr, dayErr, formErr, draftErr, stampOf, sameIssue, sameName, lockZips, NO_SCREEN } from './job-work.ts';
import type { JwDeps } from './job-work.ts';

export const BIG_PCS = 1500;
const CHANNELS = ['ETSY', 'SHOPIFY', 'B2B', 'ONLINE'];
const PREFIX: Record<string, string> = {
  'tablecloth': 'TC', 'table runner': 'TR', 'runner': 'RN', 'pillow cover': 'PC', 'cushion cover': 'CC', 'quilt': 'QT', 'napkin': 'NP', 'placemat': 'PM',
  'bedsheet': 'BS', 'bed sheet': 'BS', 'curtain': 'CT', 'apron': 'AP', 'coaster': 'CO', 'towel': 'TW', 'duvet cover': 'DC', 'throw': 'TH', 'bag': 'BG',
};
export interface CustomDeps extends JwDeps {
  printerSku?: (sql: Sql, sku: string) => Promise<boolean>;
}
export interface CustomInput {
  requestId: string; empType: string; empName: string; custOrder: string; articleType: string; subtype: string; color: string; size: string;
  pieces: number | string; date?: string; remarks?: string; zipsIssued?: number | string; ruffleMetres?: number | string; ruffleFabricUsed?: string;
  bigOk?: boolean; again?: boolean;
  id?: string; time?: string;   // the page's draft id, and the time of day to write (job-work.ts)
  sku?: string;                 // typed by hand; left out when the code is to be found or minted
}
/** A typed SKU becomes a record's own name on the Custom SKUs list, so what a database key cannot hold is refused. */
const SKU_OK = /^[^.#$[\]/\u0000-\u001f\u007f]{1,80}$/;
/** Is the item cut from cloth? The page's ptTcCutReq (core/look-alike-skus.js), and "yes" for what it has no rule for. */
const cutReq = (articleType: string, subtype: string) => { const t = articleType + ' ' + subtype;
  return /embroid/i.test(t) ? false : !/table\s*cloth/i.test(t) ? true : /ruffle|scallop/i.test(t); };

const s = (v: unknown) => String(v == null ? '' : v).trim();
const norm = (v: unknown) => s(v).toLowerCase();
const nf = (n: number) => Number(n).toLocaleString('en-IN');
const ist = (ms: number) => new Date(ms + 5.5 * 3600_000);

export const custChannel = (t: unknown) => { const u = s(t).toUpperCase();
  return CHANNELS.find(c => u === c || u.startsWith(c + ' ') || u.startsWith(c + '-') || u.startsWith(c + '#')) || (/^SHP-/.test(u) ? 'SHOPIFY' : /^ONL-/.test(u) ? 'ONLINE' : /^B2B-/.test(u) ? 'B2B' : ''); };
export const custPrefix = (articleType: unknown) => {
  const key = norm(articleType);
  return PREFIX[key] || key.split(/\s+/).filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 3) || 'CU';
};
const sameItem = (r: any, at: string, sub: string, col: string, sz: string) =>
  [r.articleType, r.articleSubtype ?? r.subtype, r.color, r.size].map(norm).join('|') === [at, sub, col, sz].map(norm).join('|');

export function checkCustomInput(x: any): string {
  const r = reqErr(x); if (r) return r;
  if (!s(x.custOrder)) return 'Type the Order ID, or pick ETSY / SHOPIFY / B2B / ONLINE.';
  if (!s(x.empType)) return 'Select the employment type.';
  if (!s(x.empName)) return 'Enter the employee.';
  if (!s(x.articleType)) return 'Select the article type.';
  if (!s(x.subtype)) return 'Select the article subtype.';
  if (!s(x.color)) return 'Type the colour.';
  if (!s(x.size)) return 'Type the size.';
  for (const k of ['custOrder', 'articleType', 'subtype', 'color', 'size', 'empName'] as const) if (s(x[k]).length > 80) return 'One of the boxes is too long.';
  const t = s(x.pieces), n = Number(t);
  if (!t) return 'Pieces issued: type a number.';
  if (!Number.isFinite(n)) return `Pieces issued: "${t}" is not a number.`;
  if (n < 0) return `Pieces issued cannot be below 0 — you typed ${t}.`;
  if (!Number.isInteger(n)) return `Pieces issued must be whole pieces — you typed ${t}.`;
  if (n === 0) return 'Pieces issued must be more than 0.';
  if (n > 1_000_000) return 'That is too many pieces.';
  const f = formErr(x, 'Issue date') || draftErr(x); if (f) return f;
  if (s(x.sku) && !SKU_OK.test(s(x.sku))) return `SKU "${s(x.sku).slice(0, 80)}" has a letter that cannot be saved ( . # $ [ ] / ).`;
  if (s(x.remarks).length > 500) return 'Remarks are too long.';
  for (const k of ['zipsIssued', 'ruffleMetres'] as const) if (x[k] != null && x[k] !== '' && !(Number(x[k]) >= 0)) return `${k === 'zipsIssued' ? 'Zippers' : 'Ruffle metres'} cannot be below 0.`;
  return '';
}

export async function issueCustomJobWork(email: string, x: CustomInput, d: CustomDeps): Promise<any> {
  const bad = checkCustomInput(x);
  if (bad) throw new Error(bad);
  const perms = await d.perms(email);
  if (!mayUse(perms)) throw new Error(NO_SCREEN);
  const nowMs = d.now(), nowIso = new Date(nowMs).toISOString(), today = ist(nowMs).toISOString().slice(0, 10);
  const day = s(x.date) || today, id = x.id || 'bd_' + requestKey(email, 'issue-custom-job-work', x.requestId);
  const when = dayErr(day, today, 'Issue date', perms!.admin === true);
  if (when) throw new Error(when);
  const pcs = Number(x.pieces);
  if (pcs > BIG_PCS && x.bigOk !== true) throw new Error(`Pieces issued: ${nf(pcs)} is a lot for one custom order (more than ${nf(BIG_PCS)}). If it is right, send it again with "bigOk".`);
  const custOrder = s(x.custOrder);

  return d.tx(async sql => {
    const t = rw(sql);
    await t.lock('jw-custom-sku');   // one person at a time reads the numbers and takes the next
    const have: any = await t.get('pt_baseData/' + id);
    if (have && typeof have === 'object') return x.id ? sameIssue(have, { sku: s(x.sku) || have.sku, orderNo: '', pcs, name: x.empName }, id) : { ok: true as const, id, repeat: true, row: have };
    const type = s(x.empType), name = s(x.empName);
    const emp = (await t.list('pt_empList')).find((e: any) => Array.isArray(e) && norm(e[1]) === norm(name) && s(e[0]) === type);
    if (!emp) throw new Error(`"${name}" is not on the ${type} list.`);
    const master = (await t.list('pt_masterDB')).filter((r: any) => r && r.sku);
    const customs = (await t.list('pt_customSkus')).filter((r: any) => r && r.sku);
    // completed entries lie by day (pt_baseDone/<day>/<id>), so the two parts are put together the way the page does it
    const base: any[] = Object.values(mergeBase(await t.get('pt_baseData'), await t.get('pt_baseDone'))).filter((r: any) => r && r.sku);
    // article and subtype in the master's own spelling
    const spell = (list: string[], v: string) => list.find(a => norm(a) === norm(v)) || v;
    const at = spell([...new Set(master.map((r: any) => s(r.articleType)).filter(Boolean))], s(x.articleType));
    const sub = spell([...new Set(master.filter((r: any) => norm(r.articleType) === norm(at)).map((r: any) => s(r.subtype)).filter(Boolean))], s(x.subtype));
    const col = s(x.color), sz = s(x.size);

    // a SKU typed by hand is the one; else reuse before minting: master, then an earlier custom issue. An item known only from the Custom SKUs
    // list gets a new code, because the page (ptFindExistingSku) does not look there
    const typed = obUC(x.sku), bySku = (r: any) => obUC(r.sku) === typed;
    const inMaster = master.find(typed ? bySku : (r: any) => sameItem(r, at, sub, col, sz));
    const inBase = typed ? null : base.find((r: any) => /-CUST-/i.test(s(r.sku)) && sameItem(r, at, sub, col, sz));
    let sku = '', isNew = false, m: any = null;
    if (inMaster) {
      sku = obUC(inMaster.sku);
      if (!d.skuOf) throw new Error('The master database cannot be read on this server yet, so this item cannot be issued here — nothing was saved.');
      if (!d.printerSku) throw new Error(`${sku} is in the master; the printer check for it is not on this server yet, so it cannot be issued as a custom order here — nothing was saved.`);
      if (await d.printerSku(sql, sku)) throw new Error(`${sku} comes from a printer — issue it against its Order ID, not as a custom order.`);
      m = await d.skuOf(sql, sku);
      if (!m) throw new Error(`SKU ${sku} is not in the master database, nor on the Custom SKUs list.`);
    } else if (typed || inBase) {
      sku = typed || obUC(inBase.sku);
      if (typed && d.printerSku && await d.printerSku(sql, sku)) throw new Error(`${sku} comes from a printer — issue it against its Order ID, not as a custom order.`);
      // the list's own record says whether it takes a zipper or a ruffle; without the lookup only what was typed is known
      m = (d.skuOf && await d.skuOf(sql, sku)) || { articleType: at, subtype: sub, color: col, size: sz, _custom: true };
    } else {
      const dateStr = today.slice(2, 4) + today.slice(5, 7) + today.slice(8, 10);   // the day it is entered, whatever day the issue is dated
      const p = custPrefix(at), re = new RegExp('^' + p + '-CUST-' + dateStr + '-(\\d+)$', 'i');
      let max = 0;
      // a code can be left on a cutting or press entry alone (its issue deleted, or cut first): read only here, both registers are long
      const cuts = await t.list('pt_cuttingData'), press = await t.list('pt_pressInventory');
      for (const r of [...master, ...customs, ...base, ...cuts, ...press]) { const k = re.exec(s(r.sku)); if (k) max = Math.max(max, parseInt(k[1], 10)); }
      sku = `${p}-CUST-${dateStr}-${String(max + 1).padStart(2, '0')}`;
      isNew = true;
      m = { articleType: at, subtype: sub, color: col, size: sz, _custom: true };
    }

    if (!x.again) {
      const twin = base.find((r: any) => sameName(r.empName, emp[1]) && obUC(r.sku) === sku && s(r.custOrder) === custOrder && ptNum(r.issuePieces) === pcs && nowMs - (Date.parse(r.addedAt || '') || 0) < 120_000);
      if (twin) throw new Error(`${nf(pcs)} piece(s) of ${sku} were issued to ${emp[1]} (custom order ${custOrder}) a moment ago. This would be a SECOND, identical issue — and a second payment. Send it again with "again" if it is real.`);
    }
    const entry: any = {
      id, empType: type, empName: String(emp[1]), sku, articleType: at, articleSubtype: sub, color: col, size: sz,
      orderNo: '', issuePieces: pcs, issueDate: stampOf(day, x.time, nowMs),
      receivedPieces: 0, rejectionPieces: 0, receivingDate: '', pendingPieces: pcs, remarks: s(x.remarks),
      ...(x.zipsIssued != null && x.zipsIssued !== '' ? { zipsIssued: Number(x.zipsIssued) } : {}),
      ...(x.ruffleMetres != null && x.ruffleMetres !== '' ? { ruffleMetres: Number(x.ruffleMetres) } : {}),
      ...(s(x.ruffleFabricUsed) ? { ruffleFabricUsed: s(x.ruffleFabricUsed) } : {}),
      frozen: false, isCustom: true, custOrder, custChannel: custChannel(custOrder), addedBy: email, addedAt: nowIso,
    };
    const writes: { p: string; v: unknown }[] = [{ p: 'pt_baseData/' + id, v: entry }];
    // a code the master and the list both lack goes on the list: a new one, a typed one, or one known only from an earlier entry (bdCustomMaster)
    if (!inMaster && !customs.some((r: any) => obUC(r.sku) === sku)) {
      if (!SKU_OK.test(sku)) throw new Error(`SKU "${sku}" cannot be put on the Custom SKUs list — nothing was saved.`);
      writes.push({ p: 'pt_customSkus/' + sku, v: { sku, articleType: at, subtype: sub, color: col, size: sz, brand: '', packOf: '',
        cuttingRequired: cutReq(at, sub), isCustom: true, customOrder: custOrder, source: 'Custom Order (Job Work)', addedBy: email, addedAt: nowIso } });
    }
    let note = '';
    if (m.isZip === true || m.isRuffle === true || /ruffle/i.test(sub)) {
      if (!d.materials) throw new Error('The zipper and ruffle stock cannot be checked on this server yet, so this item cannot be issued here — nothing was saved.');
      await lockZips(t, m);
      const mat = await d.materials(sql, entry, m);
      if (mat.error) throw new Error(mat.error);
      writes.push(...mat.writes);
      note = mat.note || '';
    }
    await sql.query('select core.rt_save($1::jsonb, $2)', [JSON.stringify(writes.map(w => ({ k: 'put', p: w.p, v: w.v, t: nowIso }))), 'server · issue-custom-job-work']);
    return { ok: true as const, id, repeat: false, sku, newSku: isNew, row: entry, ...(note ? { note } : {}) };
  }, email);
}
