import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { isAdminRequest } from "@/lib/admin";
import { getPdf } from "@/lib/agreements";
import { isValidCode, normalizeCode } from "@/lib/code";
import { checkToken, clientIp, hashIp, issueToken } from "@/lib/crypto";
import { takeRateLimit } from "@/lib/rate-limit";

const noStore = { "cache-control": "private, no-store" };

/**
 * GET /api/pdf/{code}?token=…[&download=1]
 * Streams the signed PDF from Supabase. Allowed with a signer token
 * (issued at signing or via the email check below) or an admin session.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/pdf/[code]">) {
  const code = normalizeCode((await ctx.params).code);
  const url = new URL(request.url);
  const allowed = isValidCode(code) && (checkToken(url.searchParams.get("token"), "pdf", code) || isAdminRequest(request));
  if (!allowed) {
    return Response.json(
      { error: "link_expired", message: "This link has expired. Use the verify page and your email to download again." },
      { status: 403, headers: noStore },
    );
  }
  try {
    const row = await getPdf(code);
    if (!row) return Response.json({ error: "not_found" }, { status: 404, headers: noStore });
    const disposition = url.searchParams.get("download") ? "attachment" : "inline";
    return new Response(Buffer.from(row.pdf), {
      headers: {
        ...noStore,
        "content-type": "application/pdf",
        "content-length": String(row.pdf.length),
        "content-disposition": `${disposition}; filename="${code}.pdf"`,
        "x-frame-options": "SAMEORIGIN",
      },
    });
  } catch (err) {
    console.error("[pdf:get]", err);
    return Response.json({ error: "server_error" }, { status: 500, headers: noStore });
  }
}

const emailBody = z.object({ email: z.email().max(200) });

function sameEmail(a: string, b: string): boolean {
  const x = Buffer.from(a.trim().toLowerCase());
  const y = Buffer.from(b.trim().toLowerCase());
  return x.length === y.length && timingSafeEqual(x, y);
}

/** POST /api/pdf/{code} { email } → { downloadUrl } when the email matches the signer's. */
export async function POST(request: Request, ctx: RouteContext<"/api/pdf/[code]">) {
  const code = normalizeCode((await ctx.params).code);
  const body = emailBody.safeParse(await request.json().catch(() => null));
  if (!isValidCode(code) || !body.success) {
    return Response.json({ error: "invalid_input", message: "Enter a valid email." }, { status: 400, headers: noStore });
  }
  try {
    if (!(await takeRateLimit("download", hashIp(clientIp(request.headers))))) {
      return Response.json({ error: "rate_limited", message: "Too many attempts. Try again in an hour." }, { status: 429, headers: noStore });
    }
    const row = await getPdf(code);
    if (!row || !row.email || !sameEmail(row.email, body.data.email)) {
      return Response.json(
        { error: "no_match", message: "That email doesn't match this agreement. Contact MOMAR if you need a copy." },
        { status: 403, headers: noStore },
      );
    }
    const token = issueToken("pdf", code, 10 * 60);
    return Response.json({ downloadUrl: `/api/pdf/${code}?token=${encodeURIComponent(token)}&download=1` }, { headers: noStore });
  } catch (err) {
    console.error("[pdf:post]", err);
    return Response.json({ error: "server_error" }, { status: 500, headers: noStore });
  }
}
