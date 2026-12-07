import { SECRET_ENV_NAMES } from "@/lib/crypto";
import { sql } from "@/lib/db";

/** NEXT_PUBLIC_APP_URL is optional (defaults to https://partners.momar.si). */
const REQUIRED = ["ADMIN_EMAIL", "ADMIN_PASSWORD"] as const;

/**
 * GET /api/health — deployment self-check.
 * Lists missing environment variable NAMES (never values) and whether the
 * database is reachable. Safe to expose publicly.
 */
export async function GET() {
  const missing: string[] = REQUIRED.filter((k) => !process.env[k]);
  if (!SECRET_ENV_NAMES.some((k) => (process.env[k] ?? "").length >= 16)) missing.unshift("APP_SECRET");
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) missing.unshift("DATABASE_URL");
  let database: "ok" | "not_configured" | "error" = "not_configured";
  if (dbUrl) {
    try {
      await sql()`select 1 from public.agreements limit 1`;
      database = "ok";
    } catch (err) {
      console.error("[health] database check failed", err);
      database = "error";
    }
  }
  const signing = database === "ok" && !missing.includes("APP_SECRET");
  const admin = signing && !missing.includes("ADMIN_EMAIL") && !missing.includes("ADMIN_PASSWORD");
  const ok = signing && admin;
  return Response.json(
    { ok, signing, admin, database, missingEnv: missing, region: process.env.VERCEL_REGION ?? null },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
