import { formatAgreementDate, renderAgreement, TEMPLATE_VERSION } from "./agreement";
import { sha256Hex } from "./crypto";
import { buildAgreementPdf } from "./pdf";
import { BUCKET, supabaseAdmin } from "./supabase-admin";
import type { Details, SignatureInput } from "./validation";

export interface CreateAgreementInput {
  code: string;
  details: Details;
  signature: SignatureInput;
  userAgent: string;
  ipHash: string;
  signedAt?: Date;
}

export interface CreatedAgreement {
  code: string;
  pdfPath: string;
  documentSha256: string;
  /** true if this exact signer had already completed this code (safe retry). */
  replayed: boolean;
}

export class AgreementConflictError extends Error {}

function decodePng(dataUrl: string): Uint8Array {
  const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  const isPng = bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (!isPng) throw new Error("Signature is not a valid PNG");
  return new Uint8Array(bytes);
}

/**
 * Render → PDF → hash → upload (private bucket) → insert row.
 * Upload paths are deterministic and upserted, so a retry after a network
 * failure is safe.
 */
export async function createSignedAgreement(input: CreateAgreementInput): Promise<CreatedAgreement> {
  const db = supabaseAdmin();
  const { code, details, signature } = input;

  // Idempotent retry: same code, same signer → hand back the existing agreement.
  const existing = await db
    .from("agreements")
    .select("code, pdf_path, document_sha256, partner_name, ip_hash")
    .eq("code", code)
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) {
    if (existing.data.partner_name === details.partner_name && existing.data.ip_hash === input.ipHash) {
      return { code, pdfPath: existing.data.pdf_path, documentSha256: existing.data.document_sha256, replayed: true };
    }
    throw new AgreementConflictError("This agreement code has already been used");
  }

  const signedAt = input.signedAt ?? new Date();
  const date = formatAgreementDate(signedAt);
  const renderedText = renderAgreement({
    partner_name: details.partner_name,
    partner_role: details.partner_role,
    partner_company: details.partner_company,
    partner_country: details.partner_country,
    partnership_type: details.partnership_type,
    date,
    agreement_code: code,
  });

  const signaturePng = signature.method === "drawn" ? decodePng(signature.dataUrl) : null;
  const signatureSha256 = signaturePng ? sha256Hex(signaturePng) : sha256Hex(`typed:${signature.method === "typed" ? signature.text : ""}`);

  // Hash of what was agreed: shown inside the PDF (a PDF cannot contain its own hash).
  const contentSha256 = sha256Hex(
    JSON.stringify({ code, template_version: TEMPLATE_VERSION, rendered_text: renderedText, signature_sha256: signatureSha256, signed_at: signedAt.toISOString() }),
  );

  const pdf = await buildAgreementPdf({
    code,
    renderedText,
    partner: {
      name: details.partner_name,
      role: details.partner_role,
      company: details.partner_company,
      country: details.partner_country,
    },
    signature:
      signature.method === "drawn"
        ? { method: "drawn", png: signaturePng! }
        : { method: "typed", text: signature.text },
    signedAt,
    signedDate: date,
    userAgent: input.userAgent,
    contentSha256,
  });
  const documentSha256 = sha256Hex(pdf);

  const folder = `${signedAt.getUTCFullYear()}/${code}`;
  const pdfPath = `${folder}/${code}.pdf`;
  let signaturePath: string | null = null;

  if (signaturePng) {
    signaturePath = `${folder}/signature.png`;
    const up = await db.storage.from(BUCKET).upload(signaturePath, signaturePng, { contentType: "image/png", upsert: true });
    if (up.error) throw new Error(`signature upload failed: ${up.error.message}`);
  }
  const upPdf = await db.storage.from(BUCKET).upload(pdfPath, pdf, { contentType: "application/pdf", upsert: true });
  if (upPdf.error) throw new Error(`PDF upload failed: ${upPdf.error.message}`);

  const insert = await db.from("agreements").insert({
    code,
    template_version: TEMPLATE_VERSION,
    partner_name: details.partner_name,
    partner_role: details.partner_role,
    partner_company: details.partner_company,
    partner_country: details.partner_country,
    partner_email: details.partner_email,
    partnership_type: details.partnership_type,
    rendered_text: renderedText,
    signature_method: signature.method,
    signature_text: signature.method === "typed" ? signature.text : null,
    signature_path: signaturePath,
    pdf_path: pdfPath,
    document_sha256: documentSha256,
    content_sha256: contentSha256,
    signed_at: signedAt.toISOString(),
    user_agent: input.userAgent.slice(0, 500),
    ip_hash: input.ipHash,
    status: "signed",
  });
  if (insert.error) {
    if (insert.error.code === "23505") throw new AgreementConflictError("This agreement code has already been used");
    throw new Error(`insert failed: ${insert.error.message}`);
  }

  return { code, pdfPath, documentSha256, replayed: false };
}

export async function signedPdfUrl(pdfPath: string, code: string, seconds = 600): Promise<string> {
  const { data, error } = await supabaseAdmin()
    .storage.from(BUCKET)
    .createSignedUrl(pdfPath, seconds, { download: `${code}.pdf` });
  if (error || !data) throw new Error(`could not sign download URL: ${error?.message}`);
  return data.signedUrl;
}
