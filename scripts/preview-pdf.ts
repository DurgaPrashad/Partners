/**
 * Render a sample agreement PDF locally (no database, no upload):
 *
 *   npm run preview:pdf   →  writes ./preview.pdf
 */
import { writeFile } from "node:fs/promises";
import { formatAgreementDate, renderAgreement } from "../lib/agreement";
import { generateAgreementCode } from "../lib/code";
import { sha256Hex } from "../lib/crypto";
import { buildAgreementPdf } from "../lib/pdf";

async function main() {
  const code = generateAgreementCode();
  const signedAt = new Date();
  const date = formatAgreementDate(signedAt);
  const partner = { name: "Demo Partner", role: "Head of Mission Planning", company: "Example Lunar Co", country: "Slovenia" };
  const renderedText = renderAgreement({
    partner_name: partner.name,
    partner_role: partner.role,
    partner_company: partner.company,
    partner_country: partner.country,
    partnership_type: "Pilot / design partner",
    date,
    agreement_code: code,
  });
  const pdf = await buildAgreementPdf({
    code,
    renderedText,
    partner,
    signature: { method: "typed", text: partner.name },
    signedAt,
    signedDate: date,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    contentSha256: sha256Hex(renderedText),
  });
  await writeFile("preview.pdf", pdf);
  console.log(`preview.pdf written (${code}, ${pdf.length} bytes, sha256 ${sha256Hex(pdf)})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
