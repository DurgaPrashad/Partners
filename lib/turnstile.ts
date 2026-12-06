const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function turnstileEnabled(): boolean {
  return !!process.env.TURNSTILE_SECRET_KEY && !!process.env.TURNSTILE_SITE_KEY;
}

/**
 * Verify a Cloudflare Turnstile token on the server.
 * Turnstile is switched on by setting BOTH TURNSTILE_SITE_KEY and
 * TURNSTILE_SECRET_KEY. Without them, signing is protected by the rate limit
 * and a honeypot field only.
 */
export async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  if (!turnstileEnabled()) return true;
  if (!token) return false;

  const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);

  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body, cache: "no-store" });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (err) {
    console.error("[turnstile] verification request failed", err);
    return false;
  }
}
