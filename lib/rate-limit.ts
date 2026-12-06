import { supabaseAdmin } from "./supabase-admin";

export type RateLimitKind = "sign" | "download";

const LIMITS: Record<RateLimitKind, number> = { sign: 5, download: 10 };
const WINDOW_MS = 60 * 60 * 1000;

/**
 * Database-backed limiter (works across serverless instances):
 * at most LIMITS[kind] attempts per hashed IP per rolling hour.
 * Returns true if the request may proceed, and records it.
 */
export async function takeRateLimit(kind: RateLimitKind, ipHash: string): Promise<boolean> {
  const db = supabaseAdmin();
  const since = new Date(Date.now() - WINDOW_MS).toISOString();

  const { count, error } = await db
    .from("rate_limit_events")
    .select("id", { count: "exact", head: true })
    .eq("kind", kind)
    .eq("ip_hash", ipHash)
    .gte("created_at", since);

  if (error) throw new Error(`rate limit lookup failed: ${error.message}`);
  if ((count ?? 0) >= LIMITS[kind]) return false;

  const { error: insertError } = await db.from("rate_limit_events").insert({ kind, ip_hash: ipHash });
  if (insertError) throw new Error(`rate limit insert failed: ${insertError.message}`);
  return true;
}
