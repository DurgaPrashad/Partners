import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireEnv } from "./env";

export const BUCKET = "agreements";

let client: SupabaseClient | null = null;

/**
 * Server-only Supabase client using the service role (secret) key.
 * Never import this from a client component: the key bypasses RLS.
 */
export function supabaseAdmin(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("supabaseAdmin() must only run on the server");
  }
  client ??= createClient(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  return client;
}
