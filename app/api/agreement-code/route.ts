import { formatAgreementDate } from "@/lib/agreement";
import { codeExists } from "@/lib/agreements";
import { generateAgreementCode } from "@/lib/code";
import { issueToken } from "@/lib/crypto";

const CODE_TOKEN_TTL = 2 * 60 * 60; // 2 hours to review and sign

/** Issue a fresh, unused agreement code for the Review step. */
export async function POST() {
  try {
    const now = new Date();
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateAgreementCode(now);
      if (await codeExists(code)) continue;
      return Response.json(
        { code, token: issueToken("code", code, CODE_TOKEN_TTL), date: formatAgreementDate(now) },
        { headers: { "cache-control": "no-store" } },
      );
    }
    return Response.json({ error: "code_unavailable" }, { status: 503 });
  } catch (err) {
    console.error("[agreement-code]", err);
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
