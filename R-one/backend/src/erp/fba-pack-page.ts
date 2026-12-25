/* THE PACKING LIST'S TWO FBA LOOKUPS (9 Dec, step 2e). A packing list started from an FBA list (packing-lists.ts) needs
 *   fbaPlan(sql, listId)              the open FBA list it is packed for: its account and its lines (SKU, pieces), or null when the
 *                                     list is not open for packing any more
 *   boxesChanged(sql, listId, totals) the boxes changed (or were deleted): a list that was finished no longer stands
 * Both read and write the FBA list (pt_fgiSettings/_fbaLists/<id>) in the CALLER'S transaction, by the page's own rule (fblBoxesChanged,
 * inventory/fba-lists.js): "packed" is written only by Finish (the FBA list's `pack` op). When boxes change afterwards and no longer hold
 * what the list says is packed, the list goes back to 'open' with nothing packed and has to be finished again. A list that is gone, still
 * open, or that agrees with the boxes is left alone; one that somebody is shipping this minute refuses the box change.
 * The FBA lists' own lock ('fba-lists') is taken first, so a box change and an FBA list action never write the same list together. */

import type { Sql } from '../lib/pg.ts';
import { txKit } from './actions/tx-kit.ts';
import { FBL_PATH, CLAIM_MS, claimLive } from './actions/fba-lists.ts';

const s = (v: unknown) => String(v == null ? '' : v).trim();
const uc = (v: unknown) => s(v).toUpperCase();
const num = (v: unknown) => { const n = parseFloat(String(v)); return isFinite(n) ? n : 0; };
const keyOfSku = (list: any, sku: string): string | undefined => Object.keys(list.lines || {}).find(k => uc(list.lines[k].sku) === uc(sku));
const OPEN = ['open', 'packed'];
const idOk = (id: string) => /^[A-Za-z0-9_-]{1,100}$/.test(id);

export const fbaPlan = async (sql: Sql, listId: string) => {
  if (!idOk(s(listId))) return null;
  const open: any = await txKit(sql).get(`${FBL_PATH}/${s(listId)}`);
  if (!open || !OPEN.includes(open.status)) return null;
  const lines = Object.values<any>(open.lines || {}).filter(l => l && uc(l.sku) && num(l.qty) > 0).map(l => ({ sku: uc(l.sku), qty: num(l.qty) }));
  return { account: s(open.account), lines };
};

/** Do the boxes hold exactly what the list says is packed, SKU by SKU? A SKU that is not on the list does not agree. */
const boxesAgree = (list: any, totals: Record<string, number>): boolean => {
  const counts: Record<string, number> = {};
  for (const [sku, n] of Object.entries(totals || {})) { const k = keyOfSku(list, sku) || '?' + uc(sku); counts[k] = (counts[k] || 0) + num(n); }
  const keys = new Set([...Object.keys(list.lines || {}), ...Object.keys(counts)]);
  return [...keys].every(k => (counts[k] || 0) === num((list.lines || {})[k]?.packed));
};

export const boxesChanged = async (sql: Sql, listId: string, totals: Record<string, number>) => {
  const id = s(listId);
  if (!idOk(id)) throw new Error('Which FBA list? The list number is not valid — nothing was saved.');
  const t = txKit(sql);
  await t.lock('fba-lists');
  const list: any = await t.get(`${FBL_PATH}/${id}`);
  if (!list || list.status === 'open' || boxesAgree(list, totals)) return;
  if (list.status === 'shipping' && claimLive(list, Date.now())) throw new Error(`${s(list.claimBy).split('@')[0]} is working on this list just now — press Refresh in ${CLAIM_MS / 60000} minutes.`);
  const { claimBy: _by, claimAt: _at, ...rest } = list;
  const lines: Record<string, any> = {};
  for (const [k, l] of Object.entries<any>(list.lines || {})) lines[k] = { ...l, packed: 0 };
  await t.save([{ k: 'put', p: `${FBL_PATH}/${id}`, v: { ...rest, lines, status: 'open' }, t: new Date().toISOString() }], 'server · FBA list back to open (its boxes changed)');
};
