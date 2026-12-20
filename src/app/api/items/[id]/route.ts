import { and, eq } from "drizzle-orm";
import { getDb, hasDatabaseUrl } from "@/lib/db";
import { trackerItems } from "@/lib/db/schema";
import { resolveAccountFromRequest, dbUnavailable, jsonError } from "@/lib/api/auth";
import { validateStartDateInSchema, mapTrackerItemRow } from "@/lib/api/items";
import type { LocalTrackerItem } from "@/lib/types";

export const runtime = "nodejs";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!hasDatabaseUrl()) return dbUnavailable();

  const account = await resolveAccountFromRequest(req);
  if (!account) return jsonError("Unauthorized", 401);

  const { id } = await params;
  if (!id) return jsonError("Missing id", 400);

  const db = getDb();
  const existing = await db
    .select()
    .from(trackerItems)
    .where(and(eq(trackerItems.id, id), eq(trackerItems.accountId, account.id)))
    .limit(1);
  if (!existing[0]) return jsonError("Not found", 404);

  const body = (await req.json()) as Partial<LocalTrackerItem>;
  let fieldSchema = existing[0].fieldSchema as Record<string, unknown>;
  if (body.fieldSchema !== undefined) {
    const validated = validateStartDateInSchema(body.fieldSchema);
    if (!validated.ok) return jsonError(validated.error, 400);
    fieldSchema = validated.fieldSchema;
  }

  const now = new Date();
  await db
    .update(trackerItems)
    .set({
      name: body.name?.trim() ?? existing[0].name,
      icon: body.icon ?? existing[0].icon,
      color: body.color ?? existing[0].color,
      cadence: body.cadence ?? existing[0].cadence,
      displayZone: body.displayZone ?? existing[0].displayZone,
      fieldType: body.fieldType ?? existing[0].fieldType,
      fieldSchema,
      defaultTime: body.defaultTime !== undefined ? body.defaultTime : existing[0].defaultTime,
      isRecurring: body.isRecurring ?? existing[0].isRecurring,
      sortOrder: body.sortOrder ?? existing[0].sortOrder,
      isArchived: body.isArchived ?? existing[0].isArchived,
      updatedAt: now,
    })
    .where(eq(trackerItems.id, id));

  const [row] = await db.select().from(trackerItems).where(eq(trackerItems.id, id)).limit(1);
  return Response.json(mapTrackerItemRow(row));
}
