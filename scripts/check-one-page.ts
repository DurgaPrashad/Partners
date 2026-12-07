/** Checks that every partnership type renders as ONE page, with short and very long partner details.  npm run check:pdf */
import { PDFDocument } from "pdf-lib";
import { PARTNERSHIP_TYPES, formatAgreementDate, renderAgreement } from "../lib/agreement";
import { buildAgreementPdf } from "../lib/pdf";

async function main() {
  const date = formatAgreementDate(new Date());
  const cases = [
    { name: "Ana Novak", role: "Head of Mission Planning", company: "Example Lunar Co", country: "Slovenia" },
    { name: "Dr. Alexandra Maria Konstantinopoulou-Richardson", role: "Senior Vice President, Autonomous Systems Research & Development", company: "International Planetary Robotics and Geospatial Intelligence Consortium Ltd.", country: "United Kingdom of Great Britain and Northern Ireland" },
  ];
  for (const t of PARTNERSHIP_TYPES) {
    for (const [i, c] of cases.entries()) {
      const text = renderAgreement({ partner_name: c.name, partner_role: c.role, partner_company: c.company, partner_country: c.country, partnership_type: t, date, agreement_code: "MOMAR-PA-2026-ABCDEF" });
      const pdf = await buildAgreementPdf({ code: "MOMAR-PA-2026-ABCDEF", renderedText: text, partner: c, signature: { method: "typed", text: c.name }, signedAt: new Date(), signedDate: date, userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", contentSha256: "a".repeat(64) });
      const pages = (await PDFDocument.load(pdf)).getPageCount();
      console.log(`${pages === 1 ? "OK " : "XX "} pages=${pages} ${i ? "long " : "short"} ${t}`);
    }
  }
}
main();
