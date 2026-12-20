import { z } from "zod";
import { resolveAccountFromRequest, dbUnavailable, jsonError } from "@/lib/api/auth";
import { importAccountBackup } from "@/lib/backup/server";
import { parseBackupJson } from "@/lib/backup/schema";
import { hasDatabaseUrl } from "@/lib/db";

export const runtime = "nodejs";

const bodySchema = z.object({
  mode: z.enum(["merge", "overwrite"]),
  backup: z.unknown(),
});

export async function POST(req: Request) {
  if (!hasDatabaseUrl()) return dbUnavailable();

  const account = await resolveAccountFromRequest(req);
  if (!account) return jsonError("Unauthorized", 401);

  const raw = await req.json().catch(() => null);
  const parsedBody = bodySchema.safeParse(raw);
  if (!parsedBody.success) {
    return jsonError("Invalid import payload", 400);
  }

  const backup = parseBackupJson(parsedBody.data.backup);
  if (!backup.ok) {
    return jsonError(backup.error, 400);
  }

  try {
    const summary = await importAccountBackup(
      account,
      backup.data,
      parsedBody.data.mode,
    );
    return Response.json({ ok: true, summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Import failed";
    return jsonError(message, 400);
  }
}
