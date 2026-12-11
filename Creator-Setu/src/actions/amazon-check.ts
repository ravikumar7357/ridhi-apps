"use server";

import { amazonConnectionCheck, type AccountCheck } from "@/lib/mcf-check";
import { requireAdmin } from "@/lib/session";

/** "Check the Amazon connection" on the Admin page: admins only, reads only (no order is placed or cancelled). */
export async function checkAmazonConnection(): Promise<AccountCheck[]> {
  await requireAdmin();
  return amazonConnectionCheck();
}
