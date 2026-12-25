/* ACTION · EMBROIDERY CHALLANS — printed cloth out in metres, embroidered pieces back (25 Dec). The page: flow/flow-emb.js.
 *
 *   send     a new challan EMB-YYYYMM-NNN (a test order: TEMB-…) under pt_flowChallans, beside the RFD challans, kind 'emb'
 *   receive  pieces back on it, never more than it was sent for; it closes when all are back, or when the person says nothing more is coming
 *   cancel   keeps its number; only while nothing has come back on it
 * Each in one transaction on fresh data. The page writes a receipt and the closing on its own copy, so two people can both take in the last pieces.
 *
 * SENDING: how much printed cloth is back, and how many pieces may still be sent, come from the cutting, QC and printing registers; the page works
 * them out and sends them (canSend, most). What is checked here is that nobody has sent cloth of the same line since the page looked (sent).
 * Right: "Printed fabric in" (flchl), as on the page. */

import { txKit, requestKey, valuesOf, CHANGED } from './tx-kit.ts';
import { may } from './greige-po.ts';
import type { GdDeps } from './greige-po.ts';
import { DAY, KEY_OK, r2, nf, badRequest, text } from './challan-kit.ts';

export const EMB_NO = /^T?EMB-\d{6}-\d{3,}$/;
export interface EmbLine { key: string; sku: string; item?: string; fabric?: string; print?: string; metres: number; pcs: number; sent: number; canSend: number; most: number }
export interface EmbInput {
  requestId: string; op: 'send' | 'receive' | 'cancel';
  test?: boolean; reservedNo?: string; date?: string; orderNo?: string; vendor?: { code: string; name: string }; note?: string; lines?: EmbLine[];   // send
  no?: string; items?: Record<string, number>; close?: boolean;                                                                                    // receive, cancel
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
export function checkEmb(x: any): string {
  const bad = badRequest(x); if (bad) return bad;
  if (!['send', 'receive', 'cancel'].includes(x.op)) return 'Unknown operation.';
  if (x.op !== 'send' && !EMB_NO.test(String(x.no || ''))) return 'Which embroidery challan? The number looks wrong.';
  if (x.op === 'cancel') return '';
  if (!DAY.test(String(x.date || ''))) return 'The date must look like 2026-12-25.';
  if (x.op === 'receive') {
    if (!x.items || typeof x.items !== 'object' || Array.isArray(x.items) || Object.entries(x.items).some(([k, n]) => !KEY_OK.test(k) || !Number.isInteger(n) || (n as number) < 1)) return 'Pieces are whole, at least 1 — refresh the page.';
    return Object.keys(x.items).length || x.close === true ? '' : 'Type the pieces that came back.';
  }
  if (!text(x.orderNo)) return 'Which order?';
  if (!x.vendor || !text(x.vendor.name) || typeof x.vendor.code !== 'string') return 'Who embroiders it?';
  if (String(x.note ?? '').length > 5000) return 'The note is too long.';
  if (x.reservedNo !== undefined && !(new RegExp(`^${x.test ? 'TEMB' : 'EMB'}-${x.date.slice(0, 7).replace('-', '')}-\\d{3,}$`)).test(String(x.reservedNo))) return 'The challan number does not fit — press Refresh and try again.';
  if (!Array.isArray(x.lines) || !x.lines.length) return 'Tick at least one line.';
  if (x.lines.length > 300) return 'Too many lines for one challan (300 at most).';
  const once = new Set<string>();
  for (const l of x.lines) {
    if (!l || !KEY_OK.test(String(l.key || '')) || !text(l.sku) || once.has(l.key) || !num(l.sent) || !num(l.canSend) || !num(l.most)) return 'A line was sent wrong — refresh the page.';
    once.add(l.key);
    if (!num(l.metres) || !(l.metres > 0)) return `How many metres? Type them for ${l.sku}.`;
    if (l.metres > l.canSend + 0.01) return `${l.sku}: only ${nf(l.canSend)} m of its printed cloth is back and not sent`;
    if (!Number.isInteger(l.pcs) || l.pcs < 1) return `How many pieces to make? Type them for ${l.sku}.`;
    if (l.pcs > l.most) return `${l.sku}: ${l.pcs} pieces typed, at most ${l.most}`;
  }
  return '';
}

/** Pieces back on one embroidery challan, by line. */
const backOn = (c: any): Record<string, number> => { const o: Record<string, number> = {};
  for (const rc of valuesOf(c?.receipts)) for (const [k, q] of Object.entries(rc.items || {})) o[k] = (o[k] || 0) + (Number(q) || 0); return o; };

export async function embChallan(email: string, x: EmbInput, d: GdDeps): Promise<{ ok: true; no: string; closed?: boolean; repeat?: boolean }> {
  const bad = checkEmb(x); if (bad) throw new Error(bad);
  if (!may(await d.perms(email), 'flchl')) throw new Error('Embroidery is the fabric team\'s — this account has no "Printed fabric in" right.');
  const key = requestKey(email, 'plan-emb-challan', x.requestId), at = new Date(d.now()).toISOString();
  return d.tx(async sql => {
    const t = txKit(sql);
    if (x.op === 'send') {
      await t.lock('emb-send');                                                 // two people sending the same cloth: one after the other
      const all = valuesOf(await t.get('pt_flowChallans', 'kind', 'emb')), had = all.find(c => c.requestKey === key);
      if (had) return { ok: true as const, no: String(had.no), repeat: true };
      for (const l of x.lines!) {
        const sent = r2(all.filter(c => !c.cancelled).reduce((a, c) => a + valuesOf(c.lines).filter(y => y.key === l.key).reduce((n, y) => n + (+y.metres || 0), 0), 0));
        if (Math.abs(sent - l.sent) > 0.011) throw new Error(`${l.sku}: ${nf(sent)} m of it is on embroidery challans now, the page showed ${nf(l.sent)} m — nothing was saved. Press Refresh and try again.`);
      }
      const pre = x.test ? 'TEMB' : 'EMB', period = x.date!.slice(0, 7).replace('-', '');
      for (let tries = 0; tries < 5; tries++) {
        let no = x.reservedNo || '';
        if (!no) { const n = await t.nextNo(pre, period); if (!(n >= 1)) throw new Error('Could not get a challan number. Try again.'); no = `${pre}-${period}-${String(n).padStart(3, '0')}`; }
        const rec = { no, kind: 'emb', date: x.date, orderNo: text(x.orderNo).toUpperCase(), vendor: { code: x.vendor!.code, name: text(x.vendor!.name) }, note: text(x.note), at, by: email, requestKey: key,
          lines: x.lines!.map(l => ({ key: l.key, sku: text(l.sku).toUpperCase(), item: l.item || '', fabric: l.fabric || '', print: l.print || '', metres: r2(l.metres), pcs: l.pcs })) };
        if (await t.cas('pt_flowChallans/' + no, null, rec) !== CHANGED) return { ok: true as const, no };
        if (x.reservedNo) throw new Error(`Challan number ${no} was taken at the same moment — press the button again.`);
      }
      throw new Error('Could not get a free challan number. Try again.');
    }

    const no = String(x.no), path = 'pt_flowChallans/' + no, id = 'r' + key;
    await t.lock('challan|' + no);
    const c = await t.get(path);
    if (!c || typeof c !== 'object' || c.kind !== 'emb') throw new Error('That embroidery challan is not here — press Refresh.');
    if (c.receipts?.[id] || c.closed?.requestKey === key || c.cancelled?.requestKey === key) return { ok: true as const, no, closed: !!c.closed, repeat: true };
    if (c.cancelled) throw new Error(`${no} was cancelled.`);
    let next: any;
    if (x.op === 'cancel') {
      if (Object.keys(c.receipts || {}).length) throw new Error(`${no} has pieces received on it — it cannot be cancelled.`);
      if (c.closed) throw new Error(`${no} is closed — it cannot be cancelled.`);
      next = { ...c, cancelled: { at, by: email, requestKey: key } };
    } else {
      if (c.closed) throw new Error(`${no} is closed already.`);
      const lines = valuesOf(c.lines), got = backOn(c), items = x.items!;
      const strange = Object.keys(items).filter(k => !lines.some(l => l.key === k)); if (strange.length) throw new Error(`Not on ${no}: ${strange.join(', ')}.`);
      const over = lines.map(l => ({ l, most: Math.max(0, (+l.pcs || 0) - (got[l.key] || 0)) })).filter(o => (items[o.l.key] || 0) > o.most).map(o => `${o.l.sku}: ${items[o.l.key]} pieces typed, at most ${o.most}`);
      if (over.length) throw new Error(over.join(' · '));
      const full = lines.every(l => (got[l.key] || 0) + (items[l.key] || 0) >= (+l.pcs || 0));
      next = { ...c };
      if (Object.keys(items).length) next.receipts = { ...(c.receipts || {}), [id]: { at, date: x.date, by: email, items } };
      if (full || x.close === true) next.closed = { at, by: email, short: !full, requestKey: key };
    }
    if (await t.cas(path, c, next) === CHANGED) throw new Error(`${no} was changed by someone else just now — nothing was saved. Press Refresh and try again.`);
    return { ok: true as const, no, closed: !!next.closed };
  }, email);
}
