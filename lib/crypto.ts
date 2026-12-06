import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { requireEnv } from "./env";

export function sha256Hex(data: Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function secret(): string {
  return requireEnv("APP_SECRET");
}

/** SHA-256 of the IP plus a server-side salt. The raw IP is never stored. */
export function hashIp(ip: string): string {
  return sha256Hex(`${secret()}:ip:${ip}`);
}

export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers.get("x-real-ip")?.trim() || "unknown";
}

type TokenPurpose = "pdf" | "admin";

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

/**
 * Short-lived, stateless token bound to one agreement code.
 * "pdf":   lets the signer view/download their PDF after signing.
 * "admin": the admin session cookie (subject = admin email).
 */
export function issueToken(purpose: TokenPurpose, subject: string, ttlSeconds: number): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${purpose}.${subject}.${exp}`;
  return `${exp}.${sign(payload)}`;
}

export function checkToken(token: string | null | undefined, purpose: TokenPurpose, subject: string): boolean {
  if (!token) return false;
  const [expRaw, mac] = token.split(".");
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || !mac || exp < Date.now() / 1000) return false;
  const expected = Buffer.from(sign(`${purpose}.${subject}.${exp}`));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
