import { checkToken, clientIp, hashIp, issueToken } from "@/lib/crypto";
import { takeRateLimit } from "@/lib/rate-limit";
import { AgreementConflictError, createSignedAgreement, signedPdfUrl } from "@/lib/sign-service";
import { verifyTurnstile } from "@/lib/turnstile";
import { signRequestSchema } from "@/lib/validation";

const DOWNLOAD_TOKEN_TTL = 30 * 60;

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

  if (!checkToken(input.codeToken, "code", input.code)) {
    return json({ error: "code_expired", message: "Your session expired. Please review the letter again." }, 400);
  }

  try {
    const ipHash = hashIp(ip);

    if (!(await takeRateLimit("sign", ipHash))) {
      return json({ error: "rate_limited", message: "Too many attempts. Try again in an hour." }, 429);
    }

    if (!(await verifyTurnstile(input.turnstileToken, ip))) {
      return json({ error: "bot_check_failed", message: "Security check failed. Please try again." }, 403);
    }

    const created = await createSignedAgreement({
      code: input.code,
      details: input.details,
      signature: input.signature,
      userAgent: request.headers.get("user-agent") ?? "",
      ipHash,
    });

    const downloadUrl = await signedPdfUrl(created.pdfPath, created.code, 600);
    return json({
      code: created.code,
      downloadUrl,
      downloadToken: issueToken("download", created.code, DOWNLOAD_TOKEN_TTL),
    });
  } catch (err) {
    if (err instanceof AgreementConflictError) {
      return json({ error: "code_conflict", message: err.message }, 409);
    }
    console.error("[sign]", err);
    return json({ error: "server_error", message: "We couldn't save your signature. Please try again." }, 500);
  }
}
