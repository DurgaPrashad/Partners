import postgres from "postgres";

/**
 * Server-only connection to Supabase Postgres.
 * Use the *pooler* connection string (port 6543, transaction mode) on Vercel:
 *   postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
 * The `postgres` role owns the tables, so RLS (on, with no policies) still
 * blocks the public Data API while the server can read and write.
 */
const globalForDb = globalThis as unknown as { __momarSql?: postgres.Sql };

export function sql(): postgres.Sql {
  if (typeof window !== "undefined") throw new Error("db must only be used on the server");
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("Missing environment variable DATABASE_URL");
  globalForDb.__momarSql ??= postgres(url, {
    ssl: "require",
    prepare: false, // required for the transaction pooler
    max: 3,
    idle_timeout: 20,
    connect_timeout: 15,
  });
  return globalForDb.__momarSql;
}
