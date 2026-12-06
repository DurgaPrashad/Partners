import { isValidCode, normalizeCode } from "./code";
import { supabaseAdmin } from "./supabase-admin";

/** The only fields ever exposed publicly. No name, email or IP hash. */
export interface PublicAgreement {
  code: string;
  partner_company: string;
  partner_role: string;
  partnership_type: string;
  signed_at: string;
  template_version: string;
  document_sha256: string;
  status: string;
}

const PUBLIC_COLUMNS =
  "code, partner_company, partner_role, partnership_type, signed_at, template_version, document_sha256, status";

export async function getPublicAgreement(rawCode: string): Promise<PublicAgreement | null> {
  const code = normalizeCode(rawCode);
  if (!isValidCode(code)) return null;
  const { data, error } = await supabaseAdmin()
    .from("agreements")
    .select(PUBLIC_COLUMNS)
    .eq("code", code)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as PublicAgreement | null) ?? null;
}

export async function codeExists(code: string): Promise<boolean> {
  const { count, error } = await supabaseAdmin()
    .from("agreements")
    .select("id", { count: "exact", head: true })
    .eq("code", code);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}
