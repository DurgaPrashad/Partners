import { sql } from "./db";

export type RateLimitKind = "sign" | "download" | "admin_login";

const LIMITS: Record<RateLimitKind, number> = { sign: 5, download: 10, admin_login: 10 };

/**
 * Database-backed limiter (works across serverless instances):
 * at most LIMITS[kind] attempts per hashed IP per rolling hour.
 * Returns true if the request may proceed, and records it.
 */
export async function takeRateLimit(kind: RateLimitKind, ipHash: string): Promise<boolean> {
  const db = sql();
  const [{ count }] = await db<{ count: number }[]>`
    select count(*)::int as count from public.rate_limit_events
    where kind = ${kind} and ip_hash = ${ipHash} and created_at > now() - interval '1 hour'`;
  if (count >= LIMITS[kind]) return false;
  await db`insert into public.rate_limit_events (kind, ip_hash) values (${kind}, ${ipHash})`;
  return true;
}
