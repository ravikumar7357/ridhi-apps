"use server";

import { revalidatePath } from "next/cache";
import { allowed, brandsIn } from "@/lib/brand-scope";
import { previewGiftForAmazon, sendGiftToAmazon, syncAmazonOrders, type McfPreviewResult, type McfSendResult, type SyncSummary } from "@/lib/mcf-flow";
import { requireUser } from "@/lib/session";

/** What Amazon would charge and when the gift would arrive. Places nothing. */
export async function previewForAmazon(giftId: string): Promise<McfPreviewResult> {
  const user = await requireUser();
  // A person at the button also sees each item's live FBA stock.
  return previewGiftForAmazon(String(giftId ?? ""), allowed(user), { withStock: true });
}

/** Places the gift order with Amazon MCF. Only a person pressing the button gets here; nothing is sent on its own. */
export async function sendToAmazon(giftId: string): Promise<McfSendResult> {
  const user = await requireUser();
  const result = await sendGiftToAmazon(String(giftId ?? ""), allowed(user), user.id);
  revalidatePath("/orders");
  revalidatePath("/today");
  return result;
}

/**
 * "Check Amazon now": reads back what Amazon did with sent gifts right away, for the brands this person can see;
 * the gift on screen first. Budget 6 s, every Amazon call ends within 9 s. The first lookup has a try's full
 * 8 seconds, so an Amazon too slow for that is written on the gift as "could not be reached in time"; only a
 * lookup cut off by the 9-second limit (or never started) leaves no error.
 */
export async function checkAmazonNow(giftId?: string): Promise<SyncSummary> {
  const user = await requireUser();
  const scope = allowed(user);
  const brandIds = brandsIn(scope).map((brand) => brand.id);
  const summary = await syncAmazonOrders(new Date(), { brandIds, budgetMs: 6_000, firstGiftId: typeof giftId === "string" ? giftId : null });
  revalidatePath("/orders");
  revalidatePath("/today");
  return summary;
}
