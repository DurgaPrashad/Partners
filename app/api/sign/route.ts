import { clientIp, hashIp, issueToken } from "@/lib/crypto";
import { takeRateLimit } from "@/lib/rate-limit";
import { createSignedAgreement } from "@/lib/sign-service";
import { verifyTurnstile } from "@/lib/turnstile";
import { signRequestSchema } from "@/lib/validation";

const PDF_TOKEN_TTL = 2 * 60 * 60; // the signer can view/download for 2 hours

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  const ip = clientIp(request.headers);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ error: "invalid_json", message: "Request body must be JSON." }, 400);
  }

  const parsed = signRequestSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return json({ error: "invalid_input", message: first?.message, path: first?.path }, 400);
  }
  const input = parsed.data;
  if (input.website) return json({ error: "invalid_input", message: "Please try again." }, 400); // honeypot

  try {
    const ipHash = hashIp(ip);

    if (!(await takeRateLimit("sign", ipHash))) {
      return json({ error: "rate_limited", message: "Too many attempts. Try again in an hour." }, 429);
    }
    if (!(await verifyTurnstile(input.turnstileToken, ip))) {
      return json({ error: "bot_check_failed", message: "Security check failed. Please try again." }, 403);
    }

    const created = await createSignedAgreement({
      submissionId: input.submissionId,
      details: input.details,
      signature: input.signature,
      userAgent: request.headers.get("user-agent") ?? "",
      ipHash,
    });

    const token = issueToken("pdf", created.code, PDF_TOKEN_TTL);
    const base = `/api/pdf/${created.code}?token=${encodeURIComponent(token)}`;
    return json({
      code: created.code,
      documentSha256: created.documentSha256,
      previewUrl: base,
      downloadUrl: `${base}&download=1`,
    });
  } catch (err) {
    console.error("[sign]", err);
    return json({ error: "server_error", message: "We couldn't save your signature. Please try again." }, 500);
  }
}
