import { isValidCode, normalizeCode } from "./code";
import { sql } from "./db";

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

export async function getPublicAgreement(rawCode: string): Promise<PublicAgreement | null> {
  const code = normalizeCode(rawCode);
  if (!isValidCode(code)) return null;
  const rows = await sql()<PublicAgreement[]>`
    select code, partner_company, partner_role, partnership_type, signed_at::text as signed_at,
           template_version, document_sha256, status
    from public.agreements where code = ${code}`;
  return rows[0] ?? null;
}

/** Everything the admin dashboard shows (no PDF bytes). */
export interface AdminAgreement {
  code: string;
  partner_name: string;
  partner_role: string;
  partner_company: string;
  partner_country: string;
  partner_email: string | null;
  partnership_type: string;
  signature_method: string;
  signed_at: string;
  status: string;
  document_sha256: string;
  pdf_size: number | null;
  user_agent: string | null;
  /** Signed within the last 30 days (computed by the database). */
  recent: boolean;
}

export async function listAgreements(): Promise<AdminAgreement[]> {
  return sql()<AdminAgreement[]>`
    select code, partner_name, partner_role, partner_company, partner_country, partner_email,
           partnership_type, signature_method, signed_at::text as signed_at, status,
           document_sha256, pdf_size, user_agent,
           (signed_at > now() - interval '30 days') as recent
    from public.agreements order by signed_at desc`;
}

export async function getPdf(code: string): Promise<{ pdf: Uint8Array; email: string | null } | null> {
  const rows = await sql()<{ pdf_data: Buffer | null; partner_email: string | null }[]>`
    select pdf_data, partner_email from public.agreements where code = ${code}`;
  const row = rows[0];
  if (!row?.pdf_data) return null;
  return { pdf: new Uint8Array(row.pdf_data), email: row.partner_email };
}

export async function getPdfs(codes: string[] | "all"): Promise<{ code: string; pdf: Uint8Array }[]> {
  const db = sql();
  const rows =
    codes === "all"
      ? await db<{ code: string; pdf_data: Buffer }[]>`
          select code, pdf_data from public.agreements where pdf_data is not null order by signed_at asc`
      : await db<{ code: string; pdf_data: Buffer }[]>`
          select code, pdf_data from public.agreements
          where pdf_data is not null and code = any(${codes}) order by signed_at asc`;
  return rows.map((r) => ({ code: r.code, pdf: new Uint8Array(r.pdf_data) }));
}
