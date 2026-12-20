import { resolveAccountFromRequest, dbUnavailable, jsonError } from "@/lib/api/auth";
import { exportAccountBackup } from "@/lib/backup/server";
import { backupFilename } from "@/lib/backup/schema";
import { hasDatabaseUrl } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: Request) {
  if (!hasDatabaseUrl()) return dbUnavailable();

  const account = await resolveAccountFromRequest(req);
  if (!account) return jsonError("Unauthorized", 401);

  const doc = await exportAccountBackup(account);
  const filename = backupFilename(new Date());
  const body = JSON.stringify(doc, null, 2);

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
