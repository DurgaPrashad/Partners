import { formatAgreementDate, renderAgreement, TEMPLATE_VERSION } from "./agreement";
import { generateAgreementCode } from "./code";
import { sha256Hex } from "./crypto";
import { sql } from "./db";
import { buildAgreementPdf } from "./pdf";
import type { Details, SignatureInput } from "./validation";

export interface CreateAgreementInput {
  /** Random id from the browser: a retry of the same submission returns the same agreement. */
  submissionId: string;
  details: Details;
  signature: SignatureInput;
  userAgent: string;
  ipHash: string;
  signedAt?: Date;
}

export interface CreatedAgreement {
  code: string;
  documentSha256: string;
  replayed: boolean;
}

function decodePng(dataUrl: string): Uint8Array {
  const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  const isPng = bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (!isPng) throw new Error("Signature is not a valid PNG");
  return new Uint8Array(bytes);
}

/** Generate code → render → PDF → hash → store everything (incl. the PDF) in Supabase Postgres. */
export async function createSignedAgreement(input: CreateAgreementInput): Promise<CreatedAgreement> {
  const db = sql();
  const { details, signature, submissionId } = input;

  const previous = await db<{ code: string; document_sha256: string }[]>`
    select code, document_sha256 from public.agreements where submission_id = ${submissionId}`;
  if (previous[0]) return { code: previous[0].code, documentSha256: previous[0].document_sha256, replayed: true };

  const signedAt = input.signedAt ?? new Date();
  const date = formatAgreementDate(signedAt);
  const signaturePng = signature.method === "drawn" ? decodePng(signature.dataUrl) : null;
  const signatureSha256 = signaturePng ? sha256Hex(signaturePng) : sha256Hex(`typed:${signature.method === "typed" ? signature.text : ""}`);

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateAgreementCode(signedAt);
    const renderedText = renderAgreement({
      partner_name: details.partner_name,
      partner_role: details.partner_role,
      partner_company: details.partner_company,
      partner_country: details.partner_country,
      partnership_type: details.partnership_type,
      date,
      agreement_code: code,
    });
    // Printed inside the PDF (a PDF cannot contain its own file hash).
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
      signature: signaturePng ? { method: "drawn", png: signaturePng } : { method: "typed", text: signature.method === "typed" ? signature.text : details.partner_name },
      signedAt,
      signedDate: date,
      userAgent: input.userAgent,
      contentSha256,
    });
    const documentSha256 = sha256Hex(pdf);

    const inserted = await db<{ code: string }[]>`
      insert into public.agreements ${db({
        code,
        submission_id: submissionId,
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
        signature_png: signaturePng ? Buffer.from(signaturePng) : null,
        pdf_data: Buffer.from(pdf),
        pdf_size: pdf.length,
        pdf_path: `db://agreements/${code}.pdf`,
        document_sha256: documentSha256,
        content_sha256: contentSha256,
        signed_at: signedAt,
        user_agent: input.userAgent.slice(0, 500),
        ip_hash: input.ipHash,
        status: "signed",
      })}
      on conflict do nothing
      returning code`;

    if (inserted[0]) return { code, documentSha256, replayed: false };

    // Conflict: either the same submission raced in, or (very rarely) the code was taken.
    const again = await db<{ code: string; document_sha256: string }[]>`
      select code, document_sha256 from public.agreements where submission_id = ${submissionId}`;
    if (again[0]) return { code: again[0].code, documentSha256: again[0].document_sha256, replayed: true };
  }
  throw new Error("could not allocate a unique agreement code");
}
