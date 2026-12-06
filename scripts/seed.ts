/**
 * Creates one demo agreement so you can test /verify.
 *
 *   npm run seed
 *
 * Uses the same code path as /api/sign (PDF, hashes, private upload, insert).
 * Run it again and it creates another demo agreement with a new code.
 */
import { generateAgreementCode } from "../lib/code";
import { hashIp } from "../lib/crypto";
import { verifyUrl } from "../lib/env";
import { createSignedAgreement } from "../lib/sign-service";

async function main() {
  const code = generateAgreementCode();
  const created = await createSignedAgreement({
    code,
    details: {
      partner_name: "Demo Partner",
      partner_role: "Head of Mission Planning",
      partner_company: "Example Lunar Co",
      partner_country: "Slovenia",
      partner_email: "demo@example.com",
      partnership_type: "Pilot / design partner",
    },
    signature: { method: "typed", text: "Demo Partner" },
    userAgent: "seed-script",
    ipHash: hashIp("127.0.0.1"),
  });

  console.log("Demo agreement created");
  console.log("  code:   ", created.code);
  console.log("  sha256: ", created.documentSha256);
  console.log("  verify: ", verifyUrl(created.code));
  console.log("  local:   http://localhost:3000/verify/" + created.code);
  console.log("  (download it again on the verify page with demo@example.com)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
