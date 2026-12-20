import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { trackerEntries, trackerItems } from "@/lib/db/schema";
import { REMOVED_STARTER_TEMPLATE_IDS } from "@/lib/templates/starters";
import { sanitizeFieldSchema } from "@/lib/utils/item-schedule";
import { isValidDateStr } from "@/lib/utils/date";

export function validateStartDateInSchema(
  fieldSchema: Record<string, unknown> | null | undefined,
): { ok: true; fieldSchema: Record<string, unknown> } | { ok: false; error: string } {
  if (!fieldSchema || !("startDate" in fieldSchema)) {
    return { ok: true, fieldSchema: sanitizeFieldSchema(fieldSchema) };
  }
  const raw = fieldSchema.startDate;
  if (raw == null || raw === "") {
    return { ok: true, fieldSchema: sanitizeFieldSchema(fieldSchema) };
  }
  if (!isValidDateStr(raw)) {
    return { ok: false, error: "fieldSchema.startDate must be a real YYYY-MM-DD date" };
  }
  return { ok: true, fieldSchema: sanitizeFieldSchema(fieldSchema) };
}

/** Delete untouched removed starter items (0 entry rows) for an account. */
export async function cleanupUntouchedRemovedStartersForAccount(accountId: string): Promise<number> {
  const db = getDb();
  const items = await db
    .select()
    .from(trackerItems)
    .where(eq(trackerItems.accountId, accountId));
  const removed = new Set<string>(REMOVED_STARTER_TEMPLATE_IDS);
  let deleted = 0;
  for (const item of items) {
    const source = (item.fieldSchema as Record<string, unknown> | null)?.sourceTemplate;
    if (typeof source !== "string" || !removed.has(source)) continue;
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(trackerEntries)
      .where(
        and(eq(trackerEntries.accountId, accountId), eq(trackerEntries.itemId, item.id)),
      );
    if (Number(count) !== 0) continue;
    await db.delete(trackerItems).where(eq(trackerItems.id, item.id));
    deleted += 1;
  }
  return deleted;
}

export function mapTrackerItemRow(i: typeof trackerItems.$inferSelect) {
  return {
    id: i.id,
    accountId: i.accountId,
    name: i.name,
    icon: i.icon,
    color: i.color,
    cadence: i.cadence,
    displayZone: i.displayZone,
    fieldType: i.fieldType,
    fieldSchema: i.fieldSchema,
    defaultTime: i.defaultTime,
    isRecurring: i.isRecurring,
    sortOrder: i.sortOrder,
    isArchived: i.isArchived,
    createdAt: i.createdAt.toISOString(),
    updatedAt: i.updatedAt.toISOString(),
  };
}
