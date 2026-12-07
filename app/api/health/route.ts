import { sql } from "@/lib/db";

const REQUIRED = ["DATABASE_URL", "APP_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD", "NEXT_PUBLIC_APP_URL"] as const;

/**
 * GET /api/health — deployment self-check.
 * Lists missing environment variable NAMES (never values) and whether the
 * database is reachable. Safe to expose publicly.
 */
export async function GET() {
  const missing = REQUIRED.filter((k) => !process.env[k]);
  let database: "ok" | "not_configured" | "error" = "not_configured";
  if (process.env.DATABASE_URL) {
    try {
      await sql()`select 1 from public.agreements limit 1`;
      database = "ok";
    } catch (err) {
      console.error("[health] database check failed", err);
      database = "error";
    }
  }
  const ok = missing.length === 0 && database === "ok";
  return Response.json(
    { ok, database, missingEnv: missing, region: process.env.VERCEL_REGION ?? null },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
