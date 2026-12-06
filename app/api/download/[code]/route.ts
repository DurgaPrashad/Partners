import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { isValidCode, normalizeCode } from "@/lib/code";
import { checkToken, clientIp, hashIp } from "@/lib/crypto";
import { takeRateLimit } from "@/lib/rate-limit";
import { signedPdfUrl } from "@/lib/sign-service";
import { supabaseAdmin } from "@/lib/supabase-admin";

const noStore = { "cache-control": "no-store" };

async function findPdf(code: string) {
  const { data, error } = await supabaseAdmin()
    .from("agreements")
    .select("pdf_path, partner_email, status")
    .eq("code", code)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as { pdf_path: string; partner_email: string | null; status: string } | null;
}

/**
 * Right after signing: GET /api/download/{code}?token=…  (token from /api/sign, 30 min)
 * → redirects to a 10-minute signed URL for the private PDF.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/download/[code]">) {
  const code = normalizeCode((await ctx.params).code);
  const token = new URL(request.url).searchParams.get("token");

  if (!isValidCode(code) || !checkToken(token, "download", code)) {
    return Response.json(
      { error: "link_expired", message: "This download link has expired. Use the verify page and your email to download again." },
      { status: 403, headers: noStore },
    );
  }
  try {
    const row = await findPdf(code);
    if (!row) return Response.json({ error: "not_found" }, { status: 404, headers: noStore });
    const url = await signedPdfUrl(row.pdf_path, code, 600);
    return new Response(null, { status: 302, headers: { location: url, ...noStore } });
  } catch (err) {
    console.error("[download:get]", err);
    return Response.json({ error: "server_error" }, { status: 500, headers: noStore });
  }
}

const emailBody = z.object({ email: z.email().max(200) });

function sameEmail(a: string, b: string): boolean {
  const x = Buffer.from(a.trim().toLowerCase());
  const y = Buffer.from(b.trim().toLowerCase());
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Later downloads: POST /api/download/{code} with { email } — must match the
 * email the partner entered when signing. Returns { downloadUrl } (10 minutes).
 */
export async function POST(request: Request, ctx: RouteContext<"/api/download/[code]">) {
  const code = normalizeCode((await ctx.params).code);
  const body = emailBody.safeParse(await request.json().catch(() => null));
  if (!isValidCode(code) || !body.success) {
    return Response.json({ error: "invalid_input", message: "Enter a valid agreement code and email." }, { status: 400, headers: noStore });
  }

  try {
    if (!(await takeRateLimit("download", hashIp(clientIp(request.headers))))) {
      return Response.json({ error: "rate_limited", message: "Too many attempts. Try again in an hour." }, { status: 429, headers: noStore });
    }
    const row = await findPdf(code);
    // Same response for "no agreement" and "wrong email" so emails can't be probed.
    if (!row || !row.partner_email || !sameEmail(row.partner_email, body.data.email)) {
      return Response.json(
        { error: "no_match", message: "That email doesn't match this agreement. Contact MOMAR if you need a copy." },
        { status: 403, headers: noStore },
      );
    }
    const downloadUrl = await signedPdfUrl(row.pdf_path, code, 600);
    return Response.json({ downloadUrl }, { headers: noStore });
  } catch (err) {
    console.error("[download:post]", err);
    return Response.json({ error: "server_error" }, { status: 500, headers: noStore });
  }
}
