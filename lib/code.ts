/** 32 symbols: A–Z and 2–9 without the look-alikes 0, O, 1 and I. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const CODE_PATTERN = /^MOMAR-PA-\d{4}-[A-HJ-NP-Z2-9]{6}$/;

/** MOMAR-PA-YYYY-XXXXXX. 32 symbols, so `byte & 31` has no modulo bias. */
export function generateAgreementCode(now: Date = new Date()): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  const suffix = Array.from(bytes, (b) => ALPHABET[b & 31]).join("");
  return `MOMAR-PA-${now.getUTCFullYear()}-${suffix}`;
}

export function normalizeCode(input: string): string {
  return decodeURIComponent(input).trim().toUpperCase();
}

export function isValidCode(input: string): boolean {
  return CODE_PATTERN.test(input);
}
