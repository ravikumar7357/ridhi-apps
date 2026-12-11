import { automationUserId } from "@/lib/automation";
import { allowed } from "@/lib/brand-scope";
import { BRANDS, type BrandId } from "@/lib/brands";
import { db } from "@/lib/db";
import { mcfConfigured, RETRY, withDeadline } from "@/lib/mcf";
import { previewGiftForAmazon, sendGiftToAmazon } from "@/lib/mcf-flow";

/*
 * Automatic Amazon (MCF) orders, the manager's "like Shopify" request (2026-11-13). Off for every brand
 * until an admin switches it on in Settings, and only for a brand with its SP-API keys. Every job tick it
 * sends the brand's approved gifts that have waited the hold time since approval, oldest first, through
 * exactly the same preview and send as the "Send to Amazon" button, so the same protections hold: one
 * order per gift whatever happens (claim + Amazon's one order per reference), an order Amazon already has
 * (sent with the Amazon file) is only linked, and a lost answer is settled by the hourly check.
 *
 * Safety limits:
 * - the hold after approval, so a person can still catch a mistake before anything is ordered;
 * - at most mcfAutoDailyCap orders a brand in any 24 hours, counting button sends too;
 * - Amazon is asked first; a gift it cannot ship is left for a person with the reason, never retried here;
 * - the first failure stops that brand until the next tick, so a broken key or an Amazon outage cannot
 *   loop through every gift;
 * - Amazon is tried at most MAX_AUTO_TRIES times for one gift (7 Dec 2026, Khushi): after that many ticks
 *   without an answer, the gift waits for a person instead of being tried again;
 * - a gift with any Amazon note on it (a person's earlier try, an unclear answer) is left for a person;
 * - the cron tick's time: every Amazon call (retries included) runs under the tick's deadline, and a gift
 *   is not started without time for a check and an order (RETRY.minOrderMs). Out of time before Amazon was
 *   asked anything for the gift in this tick (the gift skipped before its check, or its very first request
 *   refused for too little time, code "deadline"): the gift simply waits for the next tick, with no note and no
 *   try counted. Out of time once any request for the gift was sent in this tick (Amazon did not answer before
 *   the deadline, or answered so slowly that the next step had no time left, including a check that answered
 *   but left too little time to send): no note, but it counts as a try, so an Amazon that hangs or is always
 *   too slow still reaches MAX_AUTO_TRIES and the gift goes to a person instead of being tried for ever
 *   (and no longer blocks the gifts behind it).
 */

export type AutoSendSummary = { brands: number; sent: number; leftForPerson: number; failed: number; capped: number };

const DAY_MS = 24 * 60 * 60 * 1000;
/** Tries a gift gets when Amazon cannot be reached, before a person has to decide. */
export const MAX_AUTO_TRIES = 3;

/** The brands with automatic orders switched on and the keys to place them. */
export async function autoSendBrands(): Promise<{ brandId: BrandId; holdMinutes: number; dailyCap: number }[]> {
  const configured = BRANDS.map((brand) => brand.id).filter((id) => mcfConfigured(id));
  if (configured.length === 0) return [];
  const settings = await db.brandSettings.findMany({
    where: { brandId: { in: configured }, mcfAutoSend: true },
    select: { brandId: true, mcfAutoHoldMinutes: true, mcfAutoDailyCap: true },
  });
  return settings.map((row) => ({ brandId: row.brandId as BrandId, holdMinutes: row.mcfAutoHoldMinutes, dailyCap: row.mcfAutoDailyCap }));
}

/**
 * budgetMs: no new gift is started after it. deadlineMs (default budgetMs + 3 s): the hard limit from now
 * for every Amazon call, so retries cannot push the cron tick past it.
 */
export async function autoSendApprovedGifts(now = new Date(), options: { budgetMs?: number; deadlineMs?: number } = {}): Promise<AutoSendSummary> {
  const started = Date.now();
  const budgetMs = options.budgetMs ?? 6_000;
  const deadline = started + (options.deadlineMs ?? budgetMs + 3_000);
  const left = () => deadline - Date.now();
  const brands = await autoSendBrands();
  const summary: AutoSendSummary = { brands: brands.length, sent: 0, leftForPerson: 0, failed: 0, capped: 0 };
  if (brands.length === 0) return summary;
  const automation = await automationUserId();

  for (const brand of brands) {
    const scope = allowed({ id: automation, brandId: brand.brandId, viewBrand: null });
    const sentLastDay = await db.giftOrder.count({
      where: { mcfSentAt: { gte: new Date(now.getTime() - DAY_MS) }, campaignCreator: { campaign: { brandId: brand.brandId } } },
    });
    const room = Math.max(0, brand.dailyCap - sentLastDay);
    const waiting = await db.giftOrder.findMany({
      where: {
        status: "approved",
        mcfSentAt: null,
        mcfError: null,
        approvedAt: { lte: new Date(now.getTime() - brand.holdMinutes * 60_000) },
        campaignCreator: { campaign: { brandId: brand.brandId } },
      },
      orderBy: { approvedAt: "asc" },
      select: { id: true },
      take: room + 1,
    });
    if (waiting.length > room) summary.capped += waiting.length - room;

    for (const { id } of waiting.slice(0, room)) {
      if (Date.now() - started > budgetMs) return summary;
      // Not enough time for a check and an order: the gift waits for the next tick, untouched.
      if (left() < RETRY.minAttemptMs + RETRY.minOrderMs) return summary;
      const preview = await withDeadline(left(), () => previewGiftForAmazon(id, scope));
      if (!preview.ok) {
        // The tick ran out of time: no note. Amazon never asked for this gift: no try counted. Asked (cut off
        // waiting, or an earlier request answered so slowly the next one had no time): a try, like "could not be
        // reached". Either way the tick has no time left for more gifts.
        if (preview.outOfTime) {
          if (preview.timedOut) {
            summary.failed++;
            await countFailedTry(id);
          }
          return summary;
        }
        // Amazon unreachable: stop this brand and try again next tick. Anything else is for a person.
        if (/could not be reached/i.test(preview.error)) {
          summary.failed++;
          await countFailedTry(id);
          break;
        }
        await leaveForPerson(id, preview.error);
        summary.leftForPerson++;
        continue;
      }
      if (!preview.alreadyAtAmazon && !preview.preview.fulfillable) {
        const why = preview.preview.reasons.length ? preview.preview.reasons.join(", ") : "no reason given";
        await leaveForPerson(id, `Amazon says it cannot ship this gift (${why}).`);
        summary.leftForPerson++;
        continue;
      }
      // Amazon answered the check, but too slowly to leave time for the order: a try (a slow Amazon), otherwise
      // a permanently slow Amazon would have this gift checked on every tick for ever, blocking the ones behind it.
      // Room for the look-up before the order (minAttemptMs) as well as the order itself.
      if (left() < RETRY.minAttemptMs + RETRY.minOrderMs) {
        summary.failed++;
        await countFailedTry(id);
        return summary;
      }
      const sent = await withDeadline(left(), () => sendGiftToAmazon(id, scope, automation, now));
      if (sent.ok) {
        summary.sent++;
      } else {
        // Out of time before anything was ordered: the claim was given back with no note; next tick. The check
        // above already asked Amazon in this tick, so running out of time here always counts as a try.
        if (sent.outOfTime) {
          summary.failed++;
          await countFailedTry(id);
          return summary;
        }
        summary.failed++;
        // A refusal or an unclear answer leaves its own note (Amazon's reason), so the gift is not picked again
        // and is not counted here: only "could not be reached" or no answer in time counts towards the 3 tries.
        break;
      }
    }
  }
  return summary;
}

/** One more try without an answer; the third one hands the gift to a person. */
async function countFailedTry(giftId: string) {
  const gift = await db.giftOrder.update({ where: { id: giftId }, data: { mcfAutoTries: { increment: 1 } }, select: { mcfAutoTries: true } });
  if (gift.mcfAutoTries >= MAX_AUTO_TRIES) {
    await leaveForPerson(giftId, `Amazon could not be reached ${MAX_AUTO_TRIES} times in a row (no answer, or no answer in time), so it was not tried again.`);
    // Back to 0: if a person clears the note, the gift gets 3 fresh tries.
    await db.giftOrder.update({ where: { id: giftId }, data: { mcfAutoTries: 0 } });
  }
}

/** Marks a gift so automatic orders skip it; a person sees the reason in the gift drawer and decides. */
async function leaveForPerson(giftId: string, reason: string) {
  await db.giftOrder.updateMany({
    where: { id: giftId, mcfSentAt: null },
    data: { mcfError: `Not sent automatically: ${reason} A person can still press Send to Amazon or use the Amazon file.` },
  });
}
