import { timingSafeEqual } from "node:crypto";
import { checkToken, issueToken } from "./crypto";

export const ADMIN_COOKIE = "momar_admin";
export const ADMIN_SESSION_SECONDS = 12 * 60 * 60;

function adminEmail(): string {
  return (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Admin login is configured with ADMIN_EMAIL and ADMIN_PASSWORD (server env only). */
export function checkAdminCredentials(email: string, password: string): boolean {
  const expectedEmail = adminEmail();
  const expectedPassword = process.env.ADMIN_PASSWORD || "";
  if (!expectedEmail || !expectedPassword) return false;
  const okEmail = same(email.trim().toLowerCase(), expectedEmail);
  const okPassword = same(password, expectedPassword);
  return okEmail && okPassword;
}

export function createAdminSession(): string {
  return issueToken("admin", adminEmail(), ADMIN_SESSION_SECONDS);
}

export function isAdminSession(token: string | undefined | null): boolean {
  const email = adminEmail();
  return !!email && checkToken(token, "admin", email);
}

/** For route handlers: read the session cookie from a Request. */
export function isAdminRequest(request: Request): boolean {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.split(/;\s*/).find((c) => c.startsWith(`${ADMIN_COOKIE}=`));
  return isAdminSession(match ? decodeURIComponent(match.slice(ADMIN_COOKIE.length + 1)) : null);
}
