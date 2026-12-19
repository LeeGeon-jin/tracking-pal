import { eq } from "drizzle-orm";
import { getDb, hasDatabaseUrl } from "@/lib/db";
import { accounts } from "@/lib/db/schema";
import { hashToken, sha256HexNode } from "@/lib/utils/crypto";

export function getBearerToken(req: Request): string | null {
  const h = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!h) return null;
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m?.[1]?.trim() || null;
}

export async function resolveAccountFromRawToken(token: string | null | undefined) {
  if (!hasDatabaseUrl()) return null;
  const raw = token?.trim();
  if (!raw) return null;
  const tokenHash = await hashToken(raw);
  const db = getDb();
  const rows = await db.select().from(accounts).where(eq(accounts.tokenHash, tokenHash)).limit(1);
  return rows[0] ?? null;
}

export async function resolveAccountFromRequest(req: Request) {
  if (!hasDatabaseUrl()) return null;
  const token = getBearerToken(req);
  if (!token) return null;
  const tokenHash = await sha256HexNode(token);
  const db = getDb();
  const rows = await db.select().from(accounts).where(eq(accounts.tokenHash, tokenHash)).limit(1);
  return rows[0] ?? null;
}

export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export function dbUnavailable() {
  return Response.json(
    { error: "DATABASE_URL not configured", offline: true },
    { status: 503 },
  );
}
