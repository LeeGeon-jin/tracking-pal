import { eq } from "drizzle-orm";
import { getDb, hasDatabaseUrl } from "@/lib/db";
import { trackerItems } from "@/lib/db/schema";
import { resolveAccountFromRequest, dbUnavailable, jsonError } from "@/lib/api/auth";
import { validateStartDateInSchema, mapTrackerItemRow } from "@/lib/api/items";
import type { LocalTrackerItem } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!hasDatabaseUrl()) return dbUnavailable();

  const account = await resolveAccountFromRequest(req);
  if (!account) return jsonError("Unauthorized", 401);

  const body = (await req.json()) as Partial<LocalTrackerItem> & {
    name?: string;
    fieldType?: string;
    cadence?: string;
    displayZone?: string;
  };

  if (!body.name?.trim() || !body.fieldType || !body.cadence || !body.displayZone) {
    return jsonError("name, fieldType, cadence, and displayZone are required", 400);
  }

  const validated = validateStartDateInSchema(body.fieldSchema);
  if (!validated.ok) return jsonError(validated.error, 400);

  const now = new Date();
  const id = body.id || crypto.randomUUID();
  const db = getDb();

  await db.insert(trackerItems).values({
    id,
    accountId: account.id,
    name: body.name.trim(),
    icon: body.icon || "📌",
    color: body.color || "#0A84FF",
    cadence: body.cadence,
    displayZone: body.displayZone,
    fieldType: body.fieldType,
    fieldSchema: validated.fieldSchema,
    defaultTime: body.defaultTime ?? null,
    isRecurring: body.isRecurring ?? false,
    sortOrder: body.sortOrder ?? Date.now(),
    isArchived: body.isArchived ?? false,
    createdAt: body.createdAt ? new Date(body.createdAt) : now,
    updatedAt: now,
  });

  const [row] = await db.select().from(trackerItems).where(eq(trackerItems.id, id)).limit(1);
  return Response.json(mapTrackerItemRow(row), { status: 201 });
}
