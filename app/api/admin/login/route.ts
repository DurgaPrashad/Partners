import { ADMIN_COOKIE, ADMIN_SESSION_SECONDS, checkAdminCredentials, createAdminSession } from "@/lib/admin";
import { clientIp, hashIp } from "@/lib/crypto";
import { takeRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const email = String(form?.get("email") ?? "");
  const password = String(form?.get("password") ?? "");
  const back = (error: string) => Response.redirect(new URL(`/admin/login?error=${error}`, request.url), 303);

  try {
    if (!(await takeRateLimit("admin_login", hashIp(clientIp(request.headers))))) return back("rate");
  } catch (err) {
    console.error("[admin:login]", err);
    return back("server");
  }
  if (!checkAdminCredentials(email, password)) return back("invalid");

  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return new Response(null, {
    status: 303,
    headers: {
      location: "/admin",
      "set-cookie": `${ADMIN_COOKIE}=${encodeURIComponent(createAdminSession())}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ADMIN_SESSION_SECONDS}${secure}`,
    },
  });
}
